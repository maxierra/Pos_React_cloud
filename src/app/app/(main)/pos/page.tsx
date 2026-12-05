import Link from "next/link";
import { cookies } from "next/headers";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BusinessPaymentMethodRow } from "@/lib/business-payment-methods";
import { normalizeBusinessType } from "@/lib/business-types";
import { isMissingOnboardingColumnError } from "@/lib/onboarding-column";
import type { ScaleBarcodeMode } from "@/lib/scale-barcode";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";
import { createClient } from "@/lib/supabase/server";
import type { QuickSaleCategoryRow } from "@/app/app/(main)/settings/quick-sale-categories-manager";

import { PosClient, type PosCustomerCredit, type PosProduct } from "@/app/app/(main)/pos/pos-client";
import { parseOnboardingGuideStep } from "@/app/app/(main)/onboarding/onboarding-guide-constants";
import type { TaxCondition } from "@/features/billing/types";

type PosProductRow = {
  id: string;
  name: string;
  category: string | null;
  size: string | null;
  color: string | null;
  image_url: string | null;
  price: number;
  barcode: string | null;
  scale_code: string | null;
  sold_by_weight: boolean;
  stock: number;
  stock_decimal: number;
};

type GastronomyConfig = {
  counterEnabled: boolean;
  deliveryEnabled: boolean;
  tablesEnabled: boolean;
};

type ServiceOrderRow = {
  id: string;
  type: "delivery" | "table";
  status: string;
  table_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  delivery_address: string | null;
  notes: string | null;
  created_at?: string | null;
  service_order_items: Array<{
    product_id: string | null;
    name: string;
    quantity: number;
    unit_price: number;
  }> | null;
};

type PosBusinessRow = {
  name: string;
  business_type?: string | null;
  scale_barcode_mode?: ScaleBarcodeMode | null;
  gastronomy_counter_enabled?: boolean | null;
  gastronomy_delivery_enabled?: boolean | null;
  gastronomy_tables_enabled?: boolean | null;
  address: string | null;
  phone: string | null;
  cuit: string | null;
  ticket_header: string | null;
  ticket_footer: string | null;
  onboarding_completed_at?: string | null;
};

type PosFiscalConfigRow = {
  is_active: boolean | null;
  billing_mode: "per_sale" | "consolidated";
  environment: "homolog" | "prod";
  tax_condition: TaxCondition | null;
  document_output_mode: "ticket" | "factura" | null;
  iibb: string | null;
  activity_start_date: string | null;
};

function toNum(v: unknown) {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ ob?: string }>;
}) {
  const sp = await searchParams;
  const cookieStore = await cookies();
  const businessId = cookieStore.get("active_business_id")?.value;

  if (!businessId) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>Punto de venta</CardTitle>
            <CardDescription>Primero tenés que crear o seleccionar un negocio.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link className="text-sm underline" href="/app/setup">
              Ir a /app/setup
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const { data: posMembership } = authData.user
    ? await supabase.from("memberships").select("role,permissions").eq("user_id", authData.user.id)
        .eq("business_id", businessId).is("deleted_at", null).maybeSingle()
    : { data: null };
  const posPermissions = (posMembership?.permissions ?? {}) as Record<string, unknown>;
  const canEditStock = posMembership?.role === "owner" || posPermissions.products_edit_stock === true;
  const { data: businessData, error: businessError } = await supabase
    .from("businesses")
    .select("name,business_type,scale_barcode_mode,gastronomy_counter_enabled,gastronomy_delivery_enabled,gastronomy_tables_enabled,address,phone,cuit,ticket_header,ticket_footer,onboarding_completed_at")
    .eq("id", businessId)
    .single();

  const { data: tableRows } = await supabase
    .from("business_tables")
    .select("id,name,active")
    .eq("business_id", businessId)
    .eq("active", true)
    .order("name", { ascending: true });

  const productRows = await fetchAllPages<PosProductRow>(async (from, to) =>
    await supabase
      .from("products")
      .select("id,name,category,size,color,image_url,price,barcode,scale_code,sold_by_weight,stock,stock_decimal")
      .eq("business_id", businessId)
      .eq("active", true)
      .order("name", { ascending: true })
      .range(from, to)
  );

  const products = productRows.map(
    (p): PosProduct => ({
      id: String(p.id),
      name: String(p.name),
      category: p.category ? String(p.category) : null,
      size: p.size ? String(p.size) : null,
      color: p.color ? String(p.color) : null,
      image_url: p.image_url ? String(p.image_url) : null,
      price: Number(p.price) || 0,
      barcode: p.barcode ? String(p.barcode) : null,
      scale_code: p.scale_code ? String(p.scale_code) : null,
      sold_by_weight: Boolean(p.sold_by_weight),
      stock: Number(p.stock) || 0,
      stock_decimal: Number(p.stock_decimal) || 0,
    })
  );

  const { data: openRegister } = await supabase
    .from("cash_registers")
    .select("id")
    .eq("business_id", businessId)
    .is("closed_at", null)
    .order("opened_at", { ascending: false })
    .limit(1)
    .single();

  const cashOpen = !!openRegister;

  const { data: fiscalConfigData } = await supabase
    .from("business_fiscal_config")
    .select("is_active,tax_condition,document_output_mode,iibb,activity_start_date,billing_mode,environment")
    .eq("business_id", businessId)
    .maybeSingle();

  const fiscalRow = fiscalConfigData as PosFiscalConfigRow | null;
  const riPerSale = fiscalRow?.is_active && fiscalRow.tax_condition === "ri" && fiscalRow.billing_mode === "per_sale";
  const { data: fiscalPoint } = riPerSale
    ? await supabase
        .from("fiscal_points_of_sale")
        .select("voucher_types")
        .eq("business_id", businessId)
        .eq("environment", fiscalRow.environment)
        .eq("is_default", true)
        .maybeSingle()
    : { data: null };

  const fiscalConfig = fiscalRow
    ? {
        isActive: Boolean(fiscalRow.is_active),
        billingMode: fiscalRow.billing_mode,
        facturaAEnabled: fiscalPoint?.voucher_types?.includes(1) ?? false,
        taxCondition: ((fiscalConfigData as PosFiscalConfigRow).tax_condition ?? "monotributo") as TaxCondition,
        documentOutputMode: ((fiscalConfigData as PosFiscalConfigRow).document_output_mode ?? "factura") as "ticket" | "factura",
        iibb: (fiscalConfigData as PosFiscalConfigRow).iibb ?? null,
        activity_start_date: (fiscalConfigData as PosFiscalConfigRow).activity_start_date ?? null,
      }
    : null;

  const business = businessData
    ? {
        name: String((businessData as PosBusinessRow).name ?? ""),
        address: (businessData as PosBusinessRow).address ?? null,
        phone: (businessData as PosBusinessRow).phone ?? null,
        cuit: (businessData as PosBusinessRow).cuit ?? null,
        iibb: (fiscalConfigData as PosFiscalConfigRow | null)?.iibb ?? null,
        activity_start_date: (fiscalConfigData as PosFiscalConfigRow | null)?.activity_start_date ?? null,
        ticket_header: (businessData as PosBusinessRow).ticket_header ?? null,
        ticket_footer: (businessData as PosBusinessRow).ticket_footer ?? null,
      }
    : null;

  await supabase.rpc("ensure_business_payment_methods", { p_business_id: businessId });
  const { data: pmRows } = await supabase
    .from("business_payment_methods")
    .select("id,business_id,method_code,label,icon_key,icon_url,is_active,sort_order,surcharge_percent")
    .eq("business_id", businessId)
    .order("sort_order", { ascending: true });

  const paymentMethodConfig = (pmRows ?? []) as BusinessPaymentMethodRow[];
  await supabase.rpc("ensure_quick_sale_categories", { p_business_id: businessId });
  const { data: quickSaleRows } = await supabase
    .from("quick_sale_categories")
    .select("id,business_id,name,active,sort_order")
    .eq("business_id", businessId)
    .eq("active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  const [{ data: customerRows }, { data: customerBalanceRows, error: customerBalancesError }] = await Promise.all([
    supabase
      .from("business_customers")
      .select("id,name,credit_limit")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
    supabase.rpc("business_customer_balances", { p_business_id: businessId }),
  ]);

  if (customerBalancesError) {
    throw new Error(`customer_balances: ${customerBalancesError.message}`);
  }

  const balances = new Map<string, number>();
  for (const row of customerBalanceRows ?? []) {
    const id = String((row as { customer_id: string }).customer_id ?? "");
    if (!id) continue;
    balances.set(id, toNum((row as { balance: unknown }).balance));
  }

  const posCustomers: PosCustomerCredit[] = ((customerRows ?? []) as Record<string, unknown>[]).map((c) => {
    const id = String(c.id ?? "");
    const creditLimit = toNum(c.credit_limit);
    const balance = Math.round(((balances.get(id) ?? 0) + Number.EPSILON) * 100) / 100;
    const available = Math.max(0, Math.round((creditLimit - balance + Number.EPSILON) * 100) / 100);
    return {
      id,
      name: String(c.name ?? ""),
      credit_limit: creditLimit,
      balance,
      available_to_spend: available,
    };
  });

  const { data: mpQrReady, error: mpRpcErr } = await supabase.rpc("business_mercadopago_qr_ready", {
    p_business_id: businessId,
  });
  const mercadoPagoQrReady = !mpRpcErr && mpQrReady === true;

  const onboardingIncomplete = isMissingOnboardingColumnError(businessError)
    ? false
    : !(businessData as PosBusinessRow | null)?.onboarding_completed_at;
  const guidePosStep = onboardingIncomplete && parseOnboardingGuideStep(sp.ob) === "pos";
  const gastronomyConfig: GastronomyConfig = {
    counterEnabled: (businessData as PosBusinessRow | null)?.gastronomy_counter_enabled ?? true,
    deliveryEnabled: (businessData as PosBusinessRow | null)?.gastronomy_delivery_enabled ?? false,
    tablesEnabled: (businessData as PosBusinessRow | null)?.gastronomy_tables_enabled ?? false,
  };

  return (
    <PosClient
      products={products}
      business={business}
      businessType={normalizeBusinessType((businessData as PosBusinessRow | null)?.business_type)}
      cashOpen={cashOpen}
      paymentMethodConfig={paymentMethodConfig}
      scaleBarcodeMode={((businessData as PosBusinessRow | null)?.scale_barcode_mode ?? "weight") as ScaleBarcodeMode}
      quickSaleCategories={(quickSaleRows ?? []) as QuickSaleCategoryRow[]}
      posCustomers={posCustomers}
      mercadoPagoQrReady={mercadoPagoQrReady}
      fiscalConfig={fiscalConfig}
      gastronomyConfig={gastronomyConfig}
      gastronomyTables={(tableRows ?? []) as Array<{ id: string; name: string; active: boolean }>}
      serviceOrders={((await supabase
        .from("service_orders")
        .select("id,type,status,table_id,customer_name,customer_phone,delivery_address,notes,created_at,service_order_items(product_id,name,quantity,unit_price)")
        .eq("business_id", businessId)
        .neq("status", "delivery_closed")
        .order("updated_at", { ascending: false })).data ?? []) as ServiceOrderRow[]}
      guidePosStep={guidePosStep}
      canEditStock={canEditStock}
    />
  );
}
