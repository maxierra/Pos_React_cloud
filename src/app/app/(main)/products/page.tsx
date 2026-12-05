import Link from "next/link";
import { cookies } from "next/headers";

import { productVatPilotEnabled } from "@/app/app/(main)/products/product-vat";

import { ProductsClient } from "@/app/app/(main)/products/products-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { normalizeBusinessType } from "@/lib/business-types";
import { isMissingOnboardingColumnError } from "@/lib/onboarding-column";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";
import { createClient } from "@/lib/supabase/server";

type MembershipRow = {
  role: string | null;
  permissions: Record<string, unknown> | null;
};

type ProductRow = {
  id: string;
  name: string;
  image_path: string | null;
  image_url: string | null;
  barcode: string | null;
  scale_code: string | null;
  category: string | null;
  variant_group: string | null;
  size: string | null;
  color: string | null;
  price: string | number;
  cost: string | number;
  sold_by_weight: boolean;
  stock: number;
  stock_decimal: string | number;
  low_stock_threshold: number;
  low_stock_threshold_decimal: string | number;
  expires_at: string | null;
  active: boolean;
};

type BusinessSummary = {
  name: string | null;
  address: string | null;
  phone: string | null;
  cuit: string | null;
};

export default async function ProductsPage() {
  const cookieStore = await cookies();
  const businessId = cookieStore.get("active_business_id")?.value;

  if (!businessId) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>Productos</CardTitle>
            <CardDescription>Primero tenes que crear o seleccionar un negocio.</CardDescription>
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
  const userId = authData.user?.id ?? null;

  const { data: bizOnb, error: bizOnbError } = await supabase
    .from("businesses")
    .select("onboarding_completed_at,business_type,name,address,phone,cuit")
    .eq("id", businessId)
    .maybeSingle();
  const onboardingIncomplete = isMissingOnboardingColumnError(bizOnbError)
    ? false
    : !(bizOnb as { onboarding_completed_at?: string | null } | null)?.onboarding_completed_at;

  const showProductVat = productVatPilotEnabled(businessId);
  const products = await fetchAllPages<ProductRow>(async (from, to) =>
    await supabase
      .from("products")
      .select(
        "id,name,image_path,image_url,barcode,scale_code,category,variant_group,size,color,price,cost,sold_by_weight,stock,stock_decimal,low_stock_threshold,low_stock_threshold_decimal,expires_at,active" + (showProductVat ? ",iva_code" : "")
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      // Supabase puede responder como maximo 1000 filas por request aunque pidamos mas.
      .range(from, to)
      .overrideTypes<ProductRow[], { merge: false }>()
  );

  const guideProductStep = onboardingIncomplete && products.length === 0;

  let canEditPrice = true;
  let canEditStock = true;
  if (userId) {
    const { data: membership } = await supabase
      .from("memberships")
      .select("role,permissions")
      .eq("user_id", userId)
      .eq("business_id", businessId)
      .is("deleted_at", null)
      .maybeSingle();
    const typedMembership = membership as MembershipRow | null;
    const role = typedMembership?.role ?? null;
    const perms = typedMembership?.permissions ?? {};
    if (role !== "owner") {
      canEditPrice = perms.products_edit_price === true;
      canEditStock = perms.products_edit_stock === true;
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-0 py-0 md:px-4 md:py-10">
      <div className="hidden space-y-1 md:block">
        <h1 className="text-2xl font-semibold tracking-tight">Productos</h1>
        <p className="text-sm text-muted-foreground">Alta, edicion y control de stock.</p>
      </div>

      <ProductsClient
        products={products}
        showProductVat={showProductVat}
        business={{
          name: ((bizOnb as BusinessSummary | null)?.name ?? "").trim() || null,
          address: ((bizOnb as BusinessSummary | null)?.address ?? "").trim() || null,
          phone: ((bizOnb as BusinessSummary | null)?.phone ?? "").trim() || null,
          cuit: ((bizOnb as BusinessSummary | null)?.cuit ?? "").trim() || null,
        }}
        businessType={normalizeBusinessType((bizOnb as { business_type?: string | null } | null)?.business_type)}
        canEditPrice={canEditPrice}
        canEditStock={canEditStock}
        guideProductStep={guideProductStep}
      />
    </div>
  );
}
