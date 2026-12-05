import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Arca, FileSystemTicketStorage, type Context } from "@arcasdk/core";
import { loadCertAndKey } from "./cert-service.js";
import { type FiscalEnvironment } from "./config.js";
import { supabaseAdmin } from "./supabase.js";
import { buildVoucherVat } from "./voucher-vat.js";

type SupportedFacturaType = 1 | 6 | 11;
type SupportedDebitNoteType = 7 | 12;
type SupportedCreditNoteType = 8 | 13;
type VoucherItem = {
  name: string;
  quantity: number;
  unitPrice: number;
};

const VOUCHER_TYPE_FACTURA_B = 6;
const VOUCHER_TYPE_FACTURA_A = 1;
const VOUCHER_TYPE_ND_B = 7;
const VOUCHER_TYPE_NC_B = 8;
const VOUCHER_TYPE_FACTURA_C = 11;
const VOUCHER_TYPE_ND_C = 12;
const VOUCHER_TYPE_NC_C = 13;

function assertSupportedFacturaType(voucherType?: number): SupportedFacturaType {
  if (voucherType === VOUCHER_TYPE_FACTURA_A || voucherType === VOUCHER_TYPE_FACTURA_B || voucherType === VOUCHER_TYPE_FACTURA_C) {
    return voucherType;
  }
  return VOUCHER_TYPE_FACTURA_C;
}

function creditNoteTypeForInvoiceType(voucherType: number): SupportedCreditNoteType {
  if (voucherType === VOUCHER_TYPE_FACTURA_B) return VOUCHER_TYPE_NC_B;
  if (voucherType === VOUCHER_TYPE_FACTURA_C) return VOUCHER_TYPE_NC_C;
  throw new Error("Solo se soportan NC B y NC C en esta version");
}

function debitNoteTypeForInvoiceType(voucherType: number): SupportedDebitNoteType {
  if (voucherType === VOUCHER_TYPE_FACTURA_B) return VOUCHER_TYPE_ND_B;
  if (voucherType === VOUCHER_TYPE_FACTURA_C) return VOUCHER_TYPE_ND_C;
  throw new Error("Solo se soportan ND B y ND C en esta version");
}

function unwrapErrors(label: string, errors?: { err?: Array<{ code?: number; msg?: string }> }) {
  if (errors?.err?.length) {
    const detail = errors.err
      .map((err) => `${err.code ?? "?"}: ${err.msg ?? "Error AFIP"}`)
      .join(" | ");
    throw new Error(`${label}: ${detail}`);
  }
}

function formatAfipDate(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function formatAfipDateDisplay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function voucherTypeLabel(voucherType: number) {
  switch (voucherType) {
    case VOUCHER_TYPE_FACTURA_A:
      return "Factura A";
    case VOUCHER_TYPE_FACTURA_B:
      return "Factura B";
    case VOUCHER_TYPE_ND_B:
      return "Nota de Debito B";
    case VOUCHER_TYPE_NC_B:
      return "Nota de Credito B";
    case VOUCHER_TYPE_FACTURA_C:
      return "Factura C";
    case VOUCHER_TYPE_ND_C:
      return "Nota de Debito C";
    case VOUCHER_TYPE_NC_C:
      return "Nota de Credito C";
    default:
      return `Comprobante ${voucherType}`;
  }
}

function receiverVatConditionForVoucherType(
  voucherType: SupportedFacturaType | SupportedDebitNoteType | SupportedCreditNoteType
) {
  return voucherType === VOUCHER_TYPE_FACTURA_A ? 1 : 5;
}

function digitsOnly(value: string | number) {
  return String(value).replace(/\D/g, "");
}

function toQrNumber(value: string | number) {
  const normalized = typeof value === "number" ? value : Number(digitsOnly(value) || "0");
  return Number.isFinite(normalized) ? normalized : 0;
}

function roundQrAmount(value: number) {
  return Math.round(value * 100) / 100;
}

function buildQrPayload(params: {
  cuit: string;
  voucherType: number;
  posNumber: number;
  voucherNumber: number;
  issueDate: string;
  total: number;
  cae: string;
  buyerDocType: number;
  buyerDocNumber: string;
}) {
  const numericBuyerDoc = toQrNumber(params.buyerDocNumber || "0");
  const data: Record<string, string | number> = {
    ver: 1,
    fecha: params.issueDate,
    cuit: toQrNumber(params.cuit),
    ptoVta: params.posNumber,
    tipoCmp: params.voucherType,
    nroCmp: params.voucherNumber,
    importe: roundQrAmount(params.total),
    moneda: "PES",
    ctz: 1,
    tipoDocRec: params.buyerDocType,
    nroDocRec: numericBuyerDoc,
    tipoCodAut: "E",
    codAut: toQrNumber(params.cae),
  };
  const base64 = Buffer.from(JSON.stringify(data), "utf8").toString("base64");
  return `https://www.afip.gob.ar/fe/qr/?p=${base64}`;
}

async function getFiscalConfig(businessId: string) {
  const { data, error } = await supabaseAdmin
    .from("business_fiscal_config")
    .select("*")
    .eq("business_id", businessId)
    .maybeSingle();

  if (error || !data) throw new Error("Configuracion fiscal no encontrada");
  if (!data.is_active) throw new Error("Facturacion electronica no esta activa");
  return data;
}

async function getDefaultPos(businessId: string, environment: FiscalEnvironment) {
  const { data, error } = await supabaseAdmin
    .from("fiscal_points_of_sale")
    .select("*")
    .eq("business_id", businessId)
    .eq("environment", environment)
    .eq("is_default", true)
    .maybeSingle();

  if (error || !data) throw new Error("Punto de venta no configurado");
  return data;
}

async function getArcaClient(businessId: string, environment: FiscalEnvironment) {
  const { cert, key, cuit } = await loadCertAndKey(businessId, environment);
  const numericCuit = Number(String(cuit).replace(/\D/g, ""));

  const context: Context = {
    cert,
    key,
    cuit: numericCuit,
    production: environment === "prod",
    // ARCA's SOAP endpoint may still negotiate a legacy DH group. The SDK's
    // compatibility agent lowers the DH-size threshold while keeping
    // certificate verification enabled.
    useHttpsAgent: true,
    ticketStorage: new FileSystemTicketStorage({
      ticketPath: fileURLToPath(new URL(
        `../.arca-tickets/${createHash("sha256").update(cert).digest("hex")}/`,
        import.meta.url
      )),
      cuit: numericCuit,
      production: environment === "prod",
    }),
  };

  return new Arca(context);
}

export async function testConnectionWithArcaSdk(
  businessId: string,
  environment: FiscalEnvironment,
  voucherType?: number
) {
  const arca = await getArcaClient(businessId, environment);
  const pos = await getDefaultPos(businessId, environment);
  const supportedType = assertSupportedFacturaType(voucherType);
  const response = await arca.electronicBillingService.getLastVoucher(pos.pos_number, supportedType);
  unwrapErrors("ARCA SDK getLastVoucher", response.errors);

  return {
    ok: true,
    lastVoucherNumber: response.cbteNro,
    posNumber: response.ptoVta || pos.pos_number,
    voucherType: response.cbteTipo || supportedType,
  };
}

export async function getLastVoucherNumberWithArcaSdk(
  businessId: string,
  environment: FiscalEnvironment,
  voucherType?: number
) {
  return testConnectionWithArcaSdk(businessId, environment, voucherType);
}

async function loadSaleVat(businessId: string, saleId: string) {
  const [sale, lines] = await Promise.all([
    supabaseAdmin.from("sales").select("total,payment_details").eq("id", saleId).eq("business_id", businessId).single(),
    supabaseAdmin.from("sale_items").select("product_id,total").eq("sale_id", saleId).eq("business_id", businessId),
  ]);
  if (sale.error || lines.error || !sale.data || !lines.data?.length) {
    throw new Error("No se pudo obtener el detalle registrado de la venta para calcular IVA.");
  }

  const productIds = [...new Set(lines.data.map((line) => line.product_id).filter(Boolean))];
  const products = productIds.length
    ? await supabaseAdmin.from("products").select("id,iva_code").eq("business_id", businessId).in("id", productIds)
    : { data: [], error: null };
  if (products.error) throw new Error("No se pudieron consultar las alícuotas de los productos.");

  const codeByProduct = new Map(products.data?.map((product) => [product.id, product.iva_code]));
  const total = Number(sale.data.total);
  const promotion = sale.data.payment_details?.promotion as { amount?: number; discounted_product_ids?: string[] } | undefined;
  const discountedIds = new Set(promotion?.discounted_product_ids ?? []);
  const discount = Number(promotion?.amount ?? 0);
  const eligibleTotal = lines.data.reduce((sum, line) =>
    sum + (discountedIds.has(line.product_id) ? Number(line.total) : 0), 0);
  let eligibleSoFar = 0;
  let allocatedDiscount = 0;
  const breakdown = buildVoucherVat(lines.data.map((line) => {
    let gross = Number(line.total);
    if (eligibleTotal > 0 && discountedIds.has(line.product_id)) {
      eligibleSoFar += gross;
      const nextDiscount = Math.round((eligibleSoFar / eligibleTotal) * discount * 100);
      gross = (Math.round(gross * 100) - (nextDiscount - allocatedDiscount)) / 100;
      allocatedDiscount = nextDiscount;
    }
    return { gross, vatCode: codeByProduct.get(line.product_id) ?? null };
  }), total);
  return { total, breakdown };
}

export async function issueFiscalVoucherWithArcaSdk(params: {
  businessId: string;
  environment: FiscalEnvironment;
  saleId?: string | null;
  retryVoucherId?: string;
  items: VoucherItem[];
  voucherType?: number;
  buyerDocType?: number;
  buyerDocNumber?: string;
  buyerName?: string;
  buyerVatConditionId?: number;
  concept?: number;
}) {
  const fiscalConfig = await getFiscalConfig(params.businessId);
  const arca = await getArcaClient(params.businessId, params.environment);
  const pos = await getDefaultPos(params.businessId, params.environment);
  const { cuit } = await loadCertAndKey(params.businessId, params.environment);
  const voucherType = assertSupportedFacturaType(params.voucherType ?? fiscalConfig.default_voucher_type);
  if (voucherType === VOUCHER_TYPE_FACTURA_A && !pos.voucher_types?.includes(voucherType)) {
    throw new Error("Factura A no habilitada en este punto de venta.");
  }
  const buyerDocType = params.buyerDocType ?? 99;
  const buyerDocNumber = params.buyerDocNumber ?? "0";

  const total = params.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const isFacturaWithIva = voucherType === VOUCHER_TYPE_FACTURA_A || voucherType === VOUCHER_TYPE_FACTURA_B;
  const saleVat = isFacturaWithIva && params.saleId &&
    params.businessId === "5236b763-26ae-4620-b498-2554194b6e7c"
    ? await loadSaleVat(params.businessId, params.saleId)
    : null;
  const roundedTotal = saleVat?.total ?? Math.round(total * 100) / 100;
  if (voucherType === VOUCHER_TYPE_FACTURA_A && (buyerDocType !== 80 || digitsOnly(buyerDocNumber).length !== 11)) {
    throw new Error("Factura A requiere CUIT de 11 dígitos del cliente");
  }
  const netAmount = isFacturaWithIva ? Math.round((roundedTotal / 1.21) * 100) / 100 : roundedTotal;
  const ivaAmount = isFacturaWithIva ? Math.round((roundedTotal - netAmount) * 100) / 100 : 0;
  const taxBreakdown = saleVat?.breakdown ?? {
    ImpTotConc: 0,
    ImpNeto: netAmount,
    ImpOpEx: 0,
    ImpIVA: ivaAmount,
    ImpTrib: 0,
    ...(isFacturaWithIva ? { Iva: [{ Id: 5, BaseImp: netAmount, Importe: ivaAmount }] } : {}),
  };
  const receiverVatCondition = params.buyerVatConditionId ?? receiverVatConditionForVoucherType(voucherType);
  const now = new Date();
  const issueDate = formatAfipDateDisplay(now);

  const request = {
    CantReg: 1,
    PtoVta: pos.pos_number,
    CbteTipo: voucherType,
    Concepto: params.concept ?? 1,
    DocTipo: buyerDocType,
    DocNro: Number(buyerDocNumber.replace(/\D/g, "") || 0),
    CbteFch: formatAfipDate(now),
    ImpTotal: roundedTotal,
    ...taxBreakdown,
    MonId: "PES",
    MonCotiz: 1,
    CondicionIVAReceptorId: receiverVatCondition,
  };

  let result;
  if (params.retryVoucherId && params.saleId) {
    const { data: sale, error: saleError } = await supabaseAdmin.from("sales").select("total,status")
      .eq("id", params.saleId).eq("business_id", params.businessId).single();
    if (saleError || !sale || sale.status !== "paid" ||
        Math.round(Number(sale.total) * 100) !== Math.round(roundedTotal * 100)) {
      throw new Error("Solicitud fiscal rechazada: el importe del comprobante no coincide con la venta pagada.");
    }

    const last = await arca.electronicBillingService.getLastVoucher(pos.pos_number, voucherType);
    if (last.errors?.err?.length || last.cbteNro == null ||
        !Number.isSafeInteger(Number(last.cbteNro)) || Number(last.cbteNro) < 0) {
      throw new Error("Solicitud fiscal rechazada: no se pudo confirmar el último número autorizado.");
    }

    const nextNumber = Number(last.cbteNro) + 1;
    const attempt = await supabaseAdmin.from("fiscal_vouchers")
      .update({ pos_number: pos.pos_number, afip_result: {
        retryAttempt: { posNumber: pos.pos_number, voucherNumber: nextNumber },
        taxBreakdown,
        receiverVatCondition,
      } })
      .eq("id", params.retryVoucherId)
      .eq("business_id", params.businessId)
      .eq("sale_id", params.saleId)
      .eq("environment", params.environment)
      .eq("voucher_type", voucherType)
      .or(`pos_number.eq.0,pos_number.eq.${pos.pos_number}`)
      .eq("status", "pending")
      .is("cae", null)
      .select("id")
      .single();
    if (attempt.error) throw new Error("Solicitud fiscal rechazada: no se pudo registrar el intento en este punto de venta.");
    result = await arca.electronicBillingService.createVoucher({
      ...request, CbteDesde: nextNumber, CbteHasta: nextNumber,
    });
  } else {
    result = await arca.electronicBillingService.createNextVoucher(request);
  }

  const detailResponse = result.response?.FeDetResp?.FECAEDetResponse?.[0];
  if (!detailResponse?.CAE && result.response?.Errors?.Err?.length) {
    const detail = result.response.Errors.Err
      .map((err) => `${err.Code ?? "?"}: ${err.Msg ?? "Error ARCA"}`)
      .join(" | ");
    throw new Error(`ARCA rechazó el comprobante: ${detail}`);
  }

  if (!detailResponse?.CAE || !detailResponse.CAEFchVto || !detailResponse.CbteDesde) {
    const obs = detailResponse?.Observaciones?.Obs
      ?.map((item) => `${item.Code ?? "?"}: ${item.Msg ?? "Sin detalle"}`)
      .join(" | ");
    throw new Error(detailResponse?.Resultado === "R"
      ? `ARCA rechazó el comprobante: ${obs || "solicitud denegada"}`
      : "ARCA no devolvió datos suficientes para confirmar el CAE del comprobante");
  }

  const voucherNumber = detailResponse.CbteDesde;
  const cae = detailResponse.CAE;
  const caeExpires = detailResponse.CAEFchVto;
  const caeExpiresAt = `${caeExpires.slice(0, 4)}-${caeExpires.slice(4, 6)}-${caeExpires.slice(6, 8)}`;

  const qrPayload = buildQrPayload({
    cuit,
    voucherType,
    posNumber: pos.pos_number,
    voucherNumber,
    issueDate,
    total: roundedTotal,
    cae,
    buyerDocType,
    buyerDocNumber,
  });

  const authorizedRow = {
      business_id: params.businessId,
      environment: params.environment,
      sale_id: params.saleId ?? null,
      voucher_type: voucherType,
      pos_number: pos.pos_number,
      voucher_number: voucherNumber,
      concept: params.concept ?? 1,
      issue_date: issueDate,
      buyer_doc_type: buyerDocType,
      buyer_doc_number: buyerDocNumber,
      buyer_name: params.buyerName ?? "Consumidor Final",
      total: roundedTotal,
      cae,
      cae_expires_at: caeExpiresAt,
      afip_result: saleVat || voucherType === VOUCHER_TYPE_FACTURA_A
        ? { ...result.response, taxBreakdown, receiverVatCondition }
        : result.response,
      status: "approved",
      billing_mode: fiscalConfig.billing_mode,
      qr_payload: qrPayload,
      rejection_reason: null,
  };
  const vouchers = supabaseAdmin.from("fiscal_vouchers");
  const save = params.retryVoucherId
    ? vouchers.update(authorizedRow)
        .eq("id", params.retryVoucherId)
        .eq("business_id", params.businessId)
        .eq("sale_id", params.saleId)
        .eq("environment", params.environment)
        .eq("status", "pending")
        .is("cae", null)
    : vouchers.insert(authorizedRow);
  const { data: voucher, error: voucherError } = await save.select("id").single();
  if (voucherError) throw new Error(`Error guardando comprobante: ${voucherError.message}`);

  const itemRows = params.items.map((item) => ({
    voucher_id: voucher.id,
    business_id: params.businessId,
    name: item.name,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    subtotal: Math.round(item.quantity * item.unitPrice * 100) / 100,
  }));
  await supabaseAdmin.from("fiscal_voucher_items").insert(itemRows);

  await supabaseAdmin
    .from("fiscal_points_of_sale")
    .update({
      last_authorized_numbers: {
        ...(pos.last_authorized_numbers as Record<string, number> | null),
        [String(voucherType)]: voucherNumber,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", pos.id);

  return {
    voucherId: voucher.id,
    voucherType,
    voucherTypeLabel: voucherTypeLabel(voucherType),
    posNumber: pos.pos_number,
    voucherNumber,
    cae,
    caeExpiresAt,
    qrPayload,
    total: roundedTotal,
    ...(voucherType === VOUCHER_TYPE_FACTURA_A
      ? { fiscalTaxDetails: {
          kind: "itemized" as const,
          vat: taxBreakdown.ImpIVA,
          net: taxBreakdown.ImpNeto,
          exempt: taxBreakdown.ImpOpEx,
          nonTaxable: taxBreakdown.ImpTotConc,
          otherTaxes: taxBreakdown.ImpTrib,
          rates: taxBreakdown.Iva ?? [],
        } }
      : saleVat && { fiscalTaxDetails: { kind: "transparency" as const, vat: taxBreakdown.ImpIVA, otherNationalTaxes: taxBreakdown.ImpTrib } }),
  };
}

export async function issueFiscalCreditNoteWithArcaSdk(params: {
  businessId: string;
  environment: FiscalEnvironment;
  originalVoucherId: string;
}) {
  const { data: original, error: originalError } = await supabaseAdmin
    .from("fiscal_vouchers")
    .select("*, fiscal_voucher_items(*)")
    .eq("id", params.originalVoucherId)
    .eq("business_id", params.businessId)
    .maybeSingle();

  if (originalError || !original) throw new Error("Comprobante original no encontrado");
  if (original.status !== "approved") throw new Error("Solo se puede emitir NC sobre comprobantes aprobados");

  const creditNoteType = creditNoteTypeForInvoiceType(original.voucher_type);
  const arca = await getArcaClient(params.businessId, params.environment);
  const pos = await getDefaultPos(params.businessId, params.environment);
  const { cuit } = await loadCertAndKey(params.businessId, params.environment);
  const total = Number(original.total);
  const originalTaxBreakdown = creditNoteType === VOUCHER_TYPE_NC_B
    ? original.afip_result?.taxBreakdown as ReturnType<typeof buildVoucherVat> | undefined
    : undefined;
  const now = new Date();
  const issueDate = formatAfipDateDisplay(now);

  const result = await arca.electronicBillingService.createNextVoucher({
    CantReg: 1,
    PtoVta: pos.pos_number,
    CbteTipo: creditNoteType,
    Concepto: original.concept,
    DocTipo: original.buyer_doc_type,
    DocNro: Number(String(original.buyer_doc_number).replace(/\D/g, "") || 0),
    CbteFch: formatAfipDate(now),
    ImpTotal: total,
    ...(originalTaxBreakdown ?? { ImpTotConc: 0, ImpNeto: total, ImpOpEx: 0, ImpIVA: 0, ImpTrib: 0 }),
    MonId: "PES",
    MonCotiz: 1,
    CondicionIVAReceptorId: original.afip_result?.receiverVatCondition ?? receiverVatConditionForVoucherType(creditNoteType),
    CbtesAsoc: [
      {
        Tipo: original.voucher_type,
        PtoVta: original.pos_number,
        Nro: original.voucher_number,
        Cuit: String(cuit).replace(/\D/g, ""),
      },
    ],
  });

  if (result.response?.Errors?.Err?.length) {
    const detail = result.response.Errors.Err
      .map((err) => `${err.Code ?? "?"}: ${err.Msg ?? "Error ARCA"}`)
      .join(" | ");
    throw new Error(`ARCA rechazo la nota de credito: ${detail}`);
  }

  const detailResponse = result.response?.FeDetResp?.FECAEDetResponse?.[0];
  if (!detailResponse?.CAE || !detailResponse.CAEFchVto || !detailResponse.CbteDesde) {
    const obs = detailResponse?.Observaciones?.Obs
      ?.map((item) => `${item.Code ?? "?"}: ${item.Msg ?? "Sin detalle"}`)
      .join(" | ");
    throw new Error(obs ? `ARCA rechazo la nota de credito: ${obs}` : "ARCA no devolvio CAE para la nota de credito");
  }

  const voucherNumber = detailResponse.CbteDesde;
  const cae = detailResponse.CAE;
  const caeExpires = detailResponse.CAEFchVto;
  const caeExpiresAt = `${caeExpires.slice(0, 4)}-${caeExpires.slice(4, 6)}-${caeExpires.slice(6, 8)}`;

  const qrPayload = buildQrPayload({
    cuit,
    voucherType: creditNoteType,
    posNumber: pos.pos_number,
    voucherNumber,
    issueDate,
    total,
    cae,
    buyerDocType: original.buyer_doc_type,
    buyerDocNumber: String(original.buyer_doc_number),
  });

  const { data: creditNote, error: creditNoteError } = await supabaseAdmin
    .from("fiscal_vouchers")
    .insert({
      business_id: params.businessId,
      environment: params.environment,
      sale_id: original.sale_id,
      voucher_type: creditNoteType,
      pos_number: pos.pos_number,
      voucher_number: voucherNumber,
      concept: original.concept,
      issue_date: issueDate,
      buyer_doc_type: original.buyer_doc_type,
      buyer_doc_number: original.buyer_doc_number,
      buyer_name: original.buyer_name,
      total,
      cae,
      cae_expires_at: caeExpiresAt,
      afip_result: originalTaxBreakdown ? { ...result.response, taxBreakdown: originalTaxBreakdown } : result.response,
      status: "approved",
      billing_mode: original.billing_mode,
      qr_payload: qrPayload,
    })
    .select("id")
    .single();
  if (creditNoteError) throw new Error(`Error guardando NC: ${creditNoteError.message}`);

  const items = (original.fiscal_voucher_items ?? []) as Array<{
    name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
  }>;
  if (items.length) {
    await supabaseAdmin.from("fiscal_voucher_items").insert(
      items.map((item) => ({
        voucher_id: creditNote.id,
        business_id: params.businessId,
        name: item.name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        subtotal: item.subtotal,
      }))
    );
  }

  await supabaseAdmin.from("fiscal_voucher_links").insert({
    credit_note_id: creditNote.id,
    original_voucher_id: original.id,
    associated_voucher_type: original.voucher_type,
    associated_pos_number: original.pos_number,
    associated_voucher_number: original.voucher_number,
  });

  await supabaseAdmin
    .from("fiscal_vouchers")
    .update({ status: "voided_nc", updated_at: new Date().toISOString() })
    .eq("id", original.id);

  await supabaseAdmin
    .from("fiscal_points_of_sale")
    .update({
      last_authorized_numbers: {
        ...(pos.last_authorized_numbers as Record<string, number> | null),
        [String(creditNoteType)]: voucherNumber,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", pos.id);

  return {
    voucherId: creditNote.id,
    voucherType: creditNoteType,
    voucherTypeLabel: voucherTypeLabel(creditNoteType),
    posNumber: pos.pos_number,
    voucherNumber,
    cae,
    caeExpiresAt,
    qrPayload,
    total,
  };
}

export async function issueFiscalDebitNoteWithArcaSdk(params: {
  businessId: string;
  environment: FiscalEnvironment;
  originalVoucherId: string;
  items: VoucherItem[];
}) {
  const { data: original, error: originalError } = await supabaseAdmin
    .from("fiscal_vouchers")
    .select("*")
    .eq("id", params.originalVoucherId)
    .eq("business_id", params.businessId)
    .maybeSingle();

  if (originalError || !original) throw new Error("Comprobante original no encontrado");
  if (original.status !== "approved") throw new Error("Solo se puede emitir ND sobre comprobantes aprobados");
  if (!params.items.length) throw new Error("Debes indicar al menos un item");

  const debitNoteType = debitNoteTypeForInvoiceType(original.voucher_type);
  const arca = await getArcaClient(params.businessId, params.environment);
  const pos = await getDefaultPos(params.businessId, params.environment);
  const { cuit } = await loadCertAndKey(params.businessId, params.environment);
  const total = Math.round(params.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) * 100) / 100;
  const now = new Date();
  const issueDate = formatAfipDateDisplay(now);

  const result = await arca.electronicBillingService.createNextVoucher({
    CantReg: 1,
    PtoVta: pos.pos_number,
    CbteTipo: debitNoteType,
    Concepto: original.concept,
    DocTipo: original.buyer_doc_type,
    DocNro: Number(String(original.buyer_doc_number).replace(/\D/g, "") || 0),
    CbteFch: formatAfipDate(now),
    ImpTotal: total,
    ImpTotConc: 0,
    ImpNeto: total,
    ImpOpEx: 0,
    ImpIVA: 0,
    ImpTrib: 0,
    MonId: "PES",
    MonCotiz: 1,
    CondicionIVAReceptorId: receiverVatConditionForVoucherType(debitNoteType),
    CbtesAsoc: [
      {
        Tipo: original.voucher_type,
        PtoVta: original.pos_number,
        Nro: original.voucher_number,
        Cuit: String(cuit).replace(/\D/g, ""),
      },
    ],
  });

  if (result.response?.Errors?.Err?.length) {
    const detail = result.response.Errors.Err
      .map((err) => `${err.Code ?? "?"}: ${err.Msg ?? "Error ARCA"}`)
      .join(" | ");
    throw new Error(`ARCA rechazo la nota de debito: ${detail}`);
  }

  const detailResponse = result.response?.FeDetResp?.FECAEDetResponse?.[0];
  if (!detailResponse?.CAE || !detailResponse.CAEFchVto || !detailResponse.CbteDesde) {
    const obs = detailResponse?.Observaciones?.Obs
      ?.map((item) => `${item.Code ?? "?"}: ${item.Msg ?? "Sin detalle"}`)
      .join(" | ");
    throw new Error(obs ? `ARCA rechazo la nota de debito: ${obs}` : "ARCA no devolvio CAE para la nota de debito");
  }

  const voucherNumber = detailResponse.CbteDesde;
  const cae = detailResponse.CAE;
  const caeExpires = detailResponse.CAEFchVto;
  const caeExpiresAt = `${caeExpires.slice(0, 4)}-${caeExpires.slice(4, 6)}-${caeExpires.slice(6, 8)}`;

  const qrPayload = buildQrPayload({
    cuit,
    voucherType: debitNoteType,
    posNumber: pos.pos_number,
    voucherNumber,
    issueDate,
    total,
    cae,
    buyerDocType: original.buyer_doc_type,
    buyerDocNumber: String(original.buyer_doc_number),
  });

  const { data: debitNote, error: debitNoteError } = await supabaseAdmin
    .from("fiscal_vouchers")
    .insert({
      business_id: params.businessId,
      environment: params.environment,
      sale_id: original.sale_id,
      voucher_type: debitNoteType,
      pos_number: pos.pos_number,
      voucher_number: voucherNumber,
      concept: original.concept,
      issue_date: issueDate,
      buyer_doc_type: original.buyer_doc_type,
      buyer_doc_number: original.buyer_doc_number,
      buyer_name: original.buyer_name,
      total,
      cae,
      cae_expires_at: caeExpiresAt,
      afip_result: result.response,
      status: "approved",
      billing_mode: original.billing_mode,
      qr_payload: qrPayload,
    })
    .select("id")
    .single();
  if (debitNoteError) throw new Error(`Error guardando ND: ${debitNoteError.message}`);

  await supabaseAdmin.from("fiscal_voucher_items").insert(
    params.items.map((item) => ({
      voucher_id: debitNote.id,
      business_id: params.businessId,
      name: item.name,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      subtotal: Math.round(item.quantity * item.unitPrice * 100) / 100,
    }))
  );

  await supabaseAdmin.from("fiscal_voucher_links").insert({
    debit_note_id: debitNote.id,
    original_voucher_id: original.id,
    associated_voucher_type: original.voucher_type,
    associated_pos_number: original.pos_number,
    associated_voucher_number: original.voucher_number,
  });

  await supabaseAdmin
    .from("fiscal_points_of_sale")
    .update({
      last_authorized_numbers: {
        ...(pos.last_authorized_numbers as Record<string, number> | null),
        [String(debitNoteType)]: voucherNumber,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", pos.id);

  return {
    voucherId: debitNote.id,
    voucherType: debitNoteType,
    voucherTypeLabel: voucherTypeLabel(debitNoteType),
    posNumber: pos.pos_number,
    voucherNumber,
    cae,
    caeExpiresAt,
    qrPayload,
    total,
  };
}
