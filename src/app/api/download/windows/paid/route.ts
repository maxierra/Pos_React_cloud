import { NextResponse, type NextRequest } from "next/server";

import { DESKTOP_PAID_EXTERNAL_URL } from "@/lib/desktop-download";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const orderId = new URL(request.url).searchParams.get("order")?.trim() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: order } = await admin
      .from("store_orders")
      .select("status,provisioned_at,product_sku")
      .eq("id", orderId)
      .maybeSingle();

    if (
      !order ||
      order.status !== "paid" ||
      !order.provisioned_at ||
      order.product_sku !== "software_lifetime"
    ) {
      return NextResponse.json(
        { error: "La descarga se habilita cuando el pago queda acreditado." },
        { status: 403 }
      );
    }

    if (!URL.canParse(DESKTOP_PAID_EXTERNAL_URL) || new URL(DESKTOP_PAID_EXTERNAL_URL).protocol !== "https:") {
      return NextResponse.json({ error: "El enlace de descarga configurado no es válido." }, { status: 503 });
    }

    return NextResponse.redirect(DESKTOP_PAID_EXTERNAL_URL, { status: 307 });
  } catch (error) {
    console.error("[paid-download] unexpected error", error);
    return NextResponse.json({ error: "No se pudo preparar la descarga." }, { status: 500 });
  }
}
