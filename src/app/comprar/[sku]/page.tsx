import Link from "next/link";
import { notFound } from "next/navigation";

import { ComprarForm } from "@/app/comprar/comprar-form";
import { DownloadSupport } from "@/app/comprar/download-support";
import { LANDING_STORE_SKUS } from "@/lib/store-catalog";
import { formatStorePrice, getStoreProductBySku } from "@/lib/store-products";
import styles from "../checkout.module.css";

type Props = {
  params: Promise<{ sku: string }>;
  searchParams?: Promise<{ delivery?: string }>;
};

const ALLOWED = new Set<string>(LANDING_STORE_SKUS);

export default async function ComprarSkuPage({ params, searchParams }: Props) {
  const { sku } = await params;
  if (!ALLOWED.has(sku)) notFound();
  const product = await getStoreProductBySku(sku);
  if (!product) notFound();
  const localInstallation = (await searchParams)?.delivery === "local";

  if (sku === "software_lifetime") {
    return (
      <div className={styles.checkout}>
        <header className={styles.header}>
          <Link href="/" className={styles.brand} aria-label="Tienda360, inicio">Tienda<span>360</span></Link>
          <nav aria-label="Navegación de compra">
            <Link href="/">Volver al inicio</Link>
            <Link className={styles.login} href="/auth/login">Ingresar</Link>
          </nav>
        </header>

        <main className={styles.layout}>
          <section className={styles.details} aria-labelledby="checkout-title">
            <h1 id="checkout-title">Completá tu compra</h1>
            <ComprarForm product={product} deliveryType={localInstallation ? "local_installation" : "shipping"} />
          </section>

          <aside className={styles.summary} aria-labelledby="checkout-summary">
            <h2 id="checkout-summary">Resumen de compra</h2>
            <div className={styles.product}>
              <h3>{product.name}</h3>
              <p>Licencia de por vida</p>
            </div>
            <div className={styles.price}>
              <p><strong>{formatStorePrice(product.price_ars)}</strong> <span>ARS</span></p>
              <p>Pago único</p>
            </div>

            <section className={styles.steps} aria-labelledby="payment-next-steps">
              <h3 id="payment-next-steps">¿Qué pasa después de pagar?</h3>
              <ol>
                <li>Completá tus datos y pagá con <strong>Mercado Pago</strong>.</li>
                <li>Volvé a Tienda360 desde Mercado Pago para ver si tu pago se acreditó o sigue pendiente.</li>
                <li>Una vez acreditado, vas a ver <strong>Descargar Tienda360 Full</strong> y tus datos de acceso. En tu PC con Windows, hacé clic en <strong>Instalar</strong> en Microsoft Store.</li>
              </ol>
            </section>
            <DownloadSupport compact />
          </aside>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50/90 via-zinc-50 to-emerald-50/70">
      <header className="border-b border-sky-100/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-sm font-semibold text-slate-900">
            ← Volver al inicio
          </Link>
          <Link href="/auth/login" className="text-sm font-medium text-sky-800 hover:underline">
            Ingresar
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-10">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Completá tu compra</h1>
        <p className="mt-2 text-sm text-slate-600">
          {!product.includes_hardware
            ? "Completá tus datos para pagar con Mercado Pago."
            : localInstallation
              ? "Pagás con Mercado Pago y después coordinamos entrega, instalación y capacitación gratis en CABA o AMBA."
              : "Pagás con Mercado Pago y enviamos el combo gratis al interior del país."}
        </p>
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <ComprarForm product={product} deliveryType={localInstallation ? "local_installation" : "shipping"} />
        </div>
      </main>
    </div>
  );
}
