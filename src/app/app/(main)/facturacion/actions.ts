"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { randomInt } from "node:crypto";

import { createClient } from "@/lib/supabase/server";
import { fiscalSaleVoucherOptions, issueFiscalVoucher } from "@/features/billing/fiscal-client";
import type { FiscalCustomerData, FiscalVoucher, IssueVoucherResult, TaxCondition } from "@/features/billing/types";
import { canReissueFiscalVoucher } from "@/features/billing/types";

async function getBusinessId() {
  const businessId = (await cookies()).get("active_business_id")?.value;
  if (!businessId) throw new Error("Negocio no seleccionado");
  return businessId;
}

export async function emitFiscalVoucherForSale(params: {
  saleId: string;
  items: Array<{ name: string; quantity: number; unitPrice: number }>;
  concept?: number;
  fiscalCustomer?: FiscalCustomerData | null;
}): Promise<IssueVoucherResult | null> {
  const businessId = await getBusinessId();
  const supabase = await createClient();

  const { data: config } = await supabase
    .from("business_fiscal_config")
    .select("*")
    .eq("business_id", businessId)
    .maybeSingle();

  if (!config?.is_active || config.billing_mode !== "per_sale") {
    return null;
  }
  const taxCondition = (config.tax_condition as TaxCondition | null) ?? "monotributo";
  const voucherOptions = fiscalSaleVoucherOptions(taxCondition, config.default_voucher_type, params.fiscalCustomer);

  try {
    const result = await issueFiscalVoucher({
      businessId,
      environment: config.environment as "homolog" | "prod",
      saleId: params.saleId,
      items: params.items,
      ...voucherOptions,
      concept: params.concept ?? 1,
    });
    revalidatePath("/app/facturacion");
    return result;
  } catch (e) {
    await supabase.from("fiscal_vouchers").insert({
      business_id: businessId,
      environment: config.environment,
      sale_id: params.saleId,
      voucher_type: voucherOptions.voucherType,
      pos_number: 0,
      voucher_number: -randomInt(1, 2 ** 47),
      issue_date: new Date().toISOString().slice(0, 10),
      buyer_name: params.fiscalCustomer?.name ?? null,
      buyer_doc_type: voucherOptions.buyerDocType ?? 99,
      buyer_doc_number: params.fiscalCustomer?.documentNumber ?? "",
      concept: params.concept ?? 1,
      afip_result: { receiverVatCondition: voucherOptions.buyerVatConditionId },
      total: params.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0),
      status: "rejected",
      rejection_reason: e instanceof Error ? e.message : "Error AFIP",
      billing_mode: "per_sale",
    });
    throw e;
  }
}

export async function reissueFiscalVoucher(voucherId: string, input: {
  receiverVatCondition: number;
  buyerName: string;
  buyerDocNumber: string;
}) {
  const businessId = await getBusinessId();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Ingresá para reemitir un comprobante.");
  const { data: membership } = await supabase.from("memberships").select("role")
    .eq("business_id", businessId).eq("user_id", auth.user.id).is("deleted_at", null).maybeSingle();
  if (membership?.role !== "owner" && membership?.role !== "admin") {
    throw new Error("Solo los administradores del negocio pueden reemitir comprobantes.");
  }

  const { data: voucher, error } = await supabase.from("fiscal_vouchers").select("*")
    .eq("id", voucherId).eq("business_id", businessId).single();
  if (error || !voucher || !canReissueFiscalVoucher(voucher as FiscalVoucher)) {
    throw new Error("El intento no tiene un rechazo confirmado. Verificá primero el comprobante en ARCA.");
  }

  const conditions = voucher.voucher_type === 1 ? [1, 6] : [4, 5];
  if (voucher.voucher_type !== 11 && !conditions.includes(input.receiverVatCondition)) {
    throw new Error("Elegí una condición de IVA compatible con la letra del comprobante.");
  }
  const buyerDocNumber = input.buyerDocNumber.trim().replace(/[\s.-]/g, "");
  const buyerName = input.buyerName.trim();
  if (buyerDocNumber && !/^(?:\d{7,8}|\d{11})$/.test(buyerDocNumber)) throw new Error("Ingresá un DNI o CUIT válido.");
  if ((voucher.voucher_type === 1 || input.receiverVatCondition === 4) && (buyerDocNumber.length !== 11 || !buyerName)) {
    throw new Error("Completá el CUIT de 11 dígitos y la razón social.");
  }

  const [config, sale, lines, otherAttempts] = await Promise.all([
    supabase.from("business_fiscal_config").select("environment,is_active,billing_mode").eq("business_id", businessId).single(),
    supabase.from("sales").select("status").eq("id", voucher.sale_id).eq("business_id", businessId).single(),
    supabase.from("sale_items").select("name,quantity,unit_price").eq("sale_id", voucher.sale_id).eq("business_id", businessId),
    supabase.from("fiscal_vouchers").select("id,status,cae,created_at,rejection_reason").eq("sale_id", voucher.sale_id)
      .eq("business_id", businessId).order("created_at", { ascending: false }).order("id", { ascending: false }),
  ]);
  if (config.error || !config.data?.is_active || config.data.billing_mode !== "per_sale" || config.data.environment !== voucher.environment) {
    throw new Error("Activá la facturación por venta en el ambiente del comprobante original.");
  }
  if (sale.error || sale.data?.status !== "paid" || lines.error || !lines.data?.length) {
    throw new Error("La venta debe estar pagada y tener sus artículos registrados.");
  }
  if (otherAttempts.error || otherAttempts.data?.[0]?.id !== voucherId ||
      otherAttempts.data.some((attempt) => attempt.id !== voucherId && (
        attempt.cae || !canReissueFiscalVoucher({ ...voucher, ...attempt } as FiscalVoucher)
      ))) {
    throw new Error("La venta ya tiene CAE u otro intento pendiente de verificación.");
  }

  const claim = await supabase.from("fiscal_vouchers").update({ status: "pending" })
    .eq("business_id", businessId).eq("id", voucherId).eq("status", "rejected").is("cae", null)
    .select("id").maybeSingle();
  if (claim.error || !claim.data) throw new Error("Ya se está procesando este comprobante.");

  try {
    return await issueFiscalVoucher({
      businessId,
      environment: voucher.environment,
      saleId: voucher.sale_id,
      retryVoucherId: voucherId,
      voucherType: voucher.voucher_type,
      concept: voucher.concept,
      buyerDocType: buyerDocNumber.length === 11 ? 80 : buyerDocNumber ? 96 : 99,
      buyerDocNumber: buyerDocNumber || "0",
      buyerName: buyerName || undefined,
      buyerVatConditionId: voucher.voucher_type === 11 ? undefined : input.receiverVatCondition,
      items: lines.data.map((line) => ({
        name: line.name ?? "Producto",
        quantity: Number(line.quantity),
        unitPrice: Number(line.unit_price),
      })),
    });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : "No se pudo confirmar el resultado de ARCA.";
    const confirmedRejection = canReissueFiscalVoucher({
      ...voucher, status: "rejected", rejection_reason: reason,
    } as FiscalVoucher);
    await supabase.from("fiscal_vouchers")
      .update({ status: confirmedRejection ? "rejected" : "pending", rejection_reason: reason })
      .eq("id", voucherId).eq("business_id", businessId).eq("status", "pending").is("cae", null);
    throw new Error(confirmedRejection ? reason : `Resultado sin confirmar. Consultá el comprobante en ARCA antes de reintentar. ${reason}`);
  } finally {
    revalidatePath("/app/facturacion");
  }
}

export async function getFiscalVouchers(params?: {
  from?: string;
  to?: string;
  status?: string;
}): Promise<FiscalVoucher[]> {
  const businessId = await getBusinessId();
  const supabase = await createClient();

  let query = supabase
    .from("fiscal_vouchers")
    .select("*, fiscal_voucher_items(*)")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (params?.from) query = query.gte("issue_date", params.from);
  if (params?.to) query = query.lte("issue_date", params.to);
  if (params?.status) query = query.eq("status", params.status);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as FiscalVoucher[];
}

export async function getFiscalVouchersForReport(params: { from: string; to: string }): Promise<FiscalVoucher[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.from) || !/^\d{4}-\d{2}-\d{2}$/.test(params.to)) {
    throw new Error("Periodo de reporte invalido");
  }

  const businessId = await getBusinessId();
  const supabase = await createClient();
  const pageSize = 1000;
  const rows: FiscalVoucher[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("fiscal_vouchers")
      .select("*, fiscal_voucher_items(*)")
      .eq("business_id", businessId)
      .gte("issue_date", params.from)
      .lte("issue_date", params.to)
      .order("issue_date", { ascending: true })
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);
    const page = (data ?? []) as FiscalVoucher[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return rows;
}

export async function getFiscalVoucherBySaleId(saleId: string) {
  const businessId = await getBusinessId();
  const supabase = await createClient();
  const { data } = await supabase
    .from("fiscal_vouchers")
    .select("*")
    .eq("business_id", businessId)
    .eq("sale_id", saleId)
    .eq("status", "approved")
    .maybeSingle();
  return data;
}

export type PendingConsolidationRow = {
  id: string;
  sale_id: string;
  consolidated_period: string;
  status: string;
  created_at: string;
};

export async function getPendingConsolidationSummary(): Promise<{
  billingMode: "per_sale" | "consolidated" | null;
  pending: PendingConsolidationRow[];
  byPeriod: Record<string, number>;
}> {
  const businessId = await getBusinessId();
  const supabase = await createClient();

  const [{ data: config }, { data: pending }] = await Promise.all([
    supabase.from("business_fiscal_config").select("billing_mode").eq("business_id", businessId).maybeSingle(),
    supabase
      .from("fiscal_pending_consolidation")
      .select("id,sale_id,consolidated_period,status,created_at")
      .eq("business_id", businessId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const rows = (pending ?? []) as PendingConsolidationRow[];
  const byPeriod: Record<string, number> = {};
  for (const row of rows) {
    byPeriod[row.consolidated_period] = (byPeriod[row.consolidated_period] ?? 0) + 1;
  }

  return {
    billingMode: (config?.billing_mode as "per_sale" | "consolidated" | null) ?? null,
    pending: rows,
    byPeriod,
  };
}
