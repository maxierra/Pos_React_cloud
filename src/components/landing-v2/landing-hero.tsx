import { landingConfig } from "@/lib/landing-config";
import { formatStorePrice } from "@/lib/store-products";
import { ArrowRight, Check, ChevronDown, Download, Monitor } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const offerImageSizes = "(max-width: 820px) calc(100vw - 28px), (max-width: 1280px) 32vw, 404px";

const softwareModules = [
  ["Catálogo e inventario", "350.000 productos precargados, control de stock e importación desde Excel."],
  ["Punto de venta", "Registrá ventas y retomá las que dejaste en espera."],
  ["Caja diaria", "Registrá ingresos, egresos y cierres de caja."],
  ["Facturación electrónica y cobros", "Emití comprobantes con ARCA y cobrá con QR."],
  ["Etiquetas para góndolas", "Diseñá e imprimí etiquetas de precios."],
  ["Reportes y estadísticas", "Consultá ventas, costos y ganancias."],
] as const;

function OfferModules({ title }: { title: string }) {
  return (
    <details className="lp-offer-modules" open>
      <summary>
        <span><strong>{title}</strong><small>350.000 productos, ARCA, QR y más</small></span>
        <ChevronDown aria-hidden="true" />
      </summary>
      <ul>
        {softwareModules.map(([name, description]) => (
          <li key={name}>
            <Check aria-hidden="true" />
            <div><strong>{name}</strong><p>{description}</p></div>
          </li>
        ))}
      </ul>
    </details>
  );
}

export type LandingHeroProps = {
  softwarePrice?: number;
  comboPrice?: number;
  canDownloadDemo: boolean;
};

export function LandingHero({ softwarePrice, comboPrice, canDownloadDemo }: LandingHeroProps) {
  return (
    <section className="lp-hero lp-offers" id="top">
      <div className="lp-wrap">
        <div className="lp-offers-heading">
          <p className="lp-kicker">Punto de venta para Windows</p>
          <h1>Elegí cómo empezar con <em>Tienda360</em></h1>
          <p className="lp-lead">Vendé, controlá stock y caja, y facturá con ARCA desde un solo lugar.</p>
        </div>

        <div className="lp-offer-grid" id="precio">
          <article className="lp-offer lp-offer-demo" id="demo">
            <div className="lp-offer-media">
              <Image src="/banner/Tienda360_ Pantalla de ventas integral.png" alt="Pantalla de ventas con catálogo de productos y panel de cobro" fill sizes={offerImageSizes} />
            </div>
            <h2>Demo gratis</h2>
            <p>Probá todas las funciones de Tienda360.</p>
            <div className="lp-offer-price"><strong>Gratis</strong><span>3 días de prueba</span></div>
            <div className="lp-offer-actions">
              {canDownloadDemo ? (
                <>
                  <a className="lp-button" href={landingConfig.demoUrl("hero")}>Descargar demo <Download aria-hidden="true" /></a>
                  <p className="lp-demo-access-line">Usuario <strong>{landingConfig.demoUser}</strong> · Clave <strong>{landingConfig.demoPassword}</strong></p>
                </>
              ) : (
                <div className="lp-offer-device-notice">
                  <Monitor aria-hidden="true" />
                  <p><strong>Descargá la demo desde una PC</strong><span>Abrí esta página en una computadora con Windows 10 u 11.</span></p>
                </div>
              )}
            </div>
            <ul>
              <li><strong>Windows 10 y 11.</strong> Descarga sin tarjeta.</li>
              <li>Conservá tus datos al activar la licencia.</li>
            </ul>
            <OfferModules title="Todos los módulos incluidos" />
          </article>

          {softwarePrice !== undefined && (
            <article className="lp-offer lp-offer-software">
              <div className="lp-offer-media">
                <Image src="/banner/Dashboard Tienda360_ Tu Comercio en Control.png" alt="Panel de Tienda360 con indicadores de ventas, stock y caja" fill sizes={offerImageSizes} />
              </div>
              <h2>Software de gestión comercial</h2>
              <p>Si ya tenés el equipo para tu mostrador.</p>
              <div className="lp-offer-price"><strong>{formatStorePrice(softwarePrice)}</strong><span>ARS · Pago único</span></div>
              <div className="lp-offer-actions">
                <Link className="lp-button" href="/comprar/software_lifetime">Comprar software <ArrowRight aria-hidden="true" /></Link>
              </div>
              <ul>
                <li><strong>Licencia definitiva</strong> para una PC con Windows.</li>
                <li><strong>Acompañamiento</strong> con instalación, capacitación y soporte remoto.</li>
              </ul>
              <OfferModules title="Módulos incluidos" />
            </article>
          )}

          {comboPrice !== undefined && (
            <article className="lp-offer lp-offer-combo">
              <div className="lp-offer-media">
                <Image src="/combo250.png" alt="Lector de códigos de barras e impresora térmica en un mostrador" fill sizes={offerImageSizes} />
              </div>
              <h2>Combo inicial</h2>
              <p>Equipá tu mostrador usando tu propia PC.</p>
              <div className="lp-offer-price"><strong>{formatStorePrice(comboPrice)}</strong><span>ARS · Pago único</span></div>
              <div className="lp-offer-actions">
                <Link className="lp-button" href="/comprar/combo_essential">Comprar combo <ArrowRight aria-hidden="true" /></Link>
                <Link className="lp-offer-link" href="/reservar/combo_essential">Coordinar instalación en CABA o AMBA</Link>
              </div>
              <ul>
                <li><strong>Licencia definitiva</strong> para una PC.</li>
                <li><strong>Lector de códigos</strong> e <strong>impresora térmica</strong> para tickets.</li>
              </ul>
              <OfferModules title="Módulos incluidos" />
            </article>
          )}
        </div>
      </div>
    </section>
  );
}

export function LandingPresentation() {
  return (
    <section className="lp-section lp-presentation" aria-labelledby="presentacion">
      <div className="lp-wrap">
        <h2 id="presentacion">Mirá Tienda360 en funcionamiento</h2>
        <div className="lp-hero-video">
          <iframe
            src="https://www.youtube-nocookie.com/embed/eBtBLsHQrRc?rel=0"
            title="Presentación de Tienda360 para Windows"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>
    </section>
  );
}
