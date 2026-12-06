import { landingConfig } from "@/lib/landing-config";
import { formatStorePrice } from "@/lib/store-products";
import { ArrowRight, ChartNoAxesCombined, Check, FileText, Monitor, Package, QrCode } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { DemoDownloadLink } from "./demo-download-link";

export type LandingHeroProps = {
  softwarePrice?: number;
  canDownloadDemo: boolean;
};

export function LandingHero({ softwarePrice, canDownloadDemo }: LandingHeroProps) {
  return (
    <section className="lp-hero lp-offers" id="top">
      <div className="lp-wrap">
        <div className="lp-offer-layout">
          <div className="lp-offers-heading">
            <p className="lp-offer-brand">Tienda<span>360</span></p>
            <h1>Tu comercio,<br /> en control.</h1>
            <p className="lp-lead">Vendé, controlá tu stock y facturá con ARCA desde tu PC.</p>
            <div className="lp-offer-media">
              <Image
                src="/banner/Tienda360_ Pantalla de ventas integral.png"
                alt="Pantalla de ventas de Tienda360 con catálogo, cobros y vista previa del ticket"
                width={1536}
                height={1024}
                sizes="(max-width: 760px) 94vw, (max-width: 1280px) 51vw, 650px"
                preload
              />
            </div>
          </div>

          <div className="lp-offer-grid" id="precio">
            {softwarePrice !== undefined && (
              <article className="lp-offer lp-offer-software">
                <h2>Licencia definitiva</h2>
                <div className="lp-offer-price"><strong>{formatStorePrice(softwarePrice)}</strong><span>ARS</span></div>
                <ul>
                  <li><Check aria-hidden="true" />Pago único · Sin abonos mensuales</li>
                  <li><Check aria-hidden="true" />Para 1 PC con Windows</li>
                  <li><Check aria-hidden="true" />Instalación, capacitación y soporte remoto</li>
                </ul>
                <div className="lp-offer-actions">
                  <Link className="lp-button" href="/comprar/software_lifetime">Comprar licencia <ArrowRight aria-hidden="true" /></Link>
                </div>
                <div className="lp-offer-payment-note">
                  <strong>Pagás con Mercado Pago</strong>
                  <p>Cuando el pago se acredite, vas a ver tus datos de acceso y el botón para descargar Tienda360 Full. En tu PC con Windows, instalalo con un clic desde Microsoft Store.</p>
                </div>
              </article>
            )}

            <article className="lp-offer lp-offer-demo" id="demo">
              <h2>3 días gratis</h2>
              {!canDownloadDemo && (
                <div className="lp-offer-device-notice">
                  <Monitor aria-hidden="true" />
                  <p>
                    <strong>Descarga solo para PC con Windows</strong>
                    <span>Abrí esta misma página en tu PC con Windows 10 u 11 y tocá <b>Descargar demo</b>.</span>
                  </p>
                </div>
              )}
              <ul>
                <li><Check aria-hidden="true" />Windows 10 y 11 · Sin tarjeta</li>
                <li><Check aria-hidden="true" />Conservá tus datos al activar la licencia</li>
              </ul>
              <div className="lp-demo-access-box">
                <p>Acceso a la demo</p>
                <dl>
                  <div><dt>Usuario</dt><dd>{landingConfig.demoUser}</dd></div>
                  <div><dt>Clave</dt><dd>{landingConfig.demoPassword}</dd></div>
                </dl>
              </div>
              {canDownloadDemo && <div className="lp-offer-actions"><DemoDownloadLink /></div>}
            </article>
          </div>
        </div>

        <ul className="lp-offer-benefits" aria-label="Funciones incluidas">
          <li><Package aria-hidden="true" />350.000 productos precargados</li>
          <li><FileText aria-hidden="true" />Facturación ARCA</li>
          <li><QrCode aria-hidden="true" />Cobros con QR</li>
          <li><ChartNoAxesCombined aria-hidden="true" />Stock y caja diaria</li>
        </ul>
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
