import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Monitor, PlayCircle, ShieldCheck } from "lucide-react";
import { landingConfig } from "@/lib/landing-config";
import { formatStorePrice } from "@/lib/store-products";
import { DemoDownloadLink } from "./demo-download-link";
import { LicenseInstallments } from "@/components/license-installments";

export type LandingHeroProps = {
  softwarePrice?: number;
  canDownloadDemo: boolean;
};

export function LandingHero({ softwarePrice, canDownloadDemo }: LandingHeroProps) {
  return (
    <section className="win-hero" id="top">
      <div className="lp-wrap win-layout">
        <div className="win-copy">
          <p className="win-eyebrow"><Monitor size={17} /> Punto de venta para Windows</p>
          <h1>Vendé más rápido.<br /><em>Dejá las planillas.</em></h1>
          <p className="win-lead">Escaneá productos, cobrá con QR, tarjeta o efectivo y facturá con ARCA. Cada venta actualiza tu stock y tu caja.</p>
          <div id="precio">
            {softwarePrice !== undefined && <div className="win-price">
              <strong>{formatStorePrice(softwarePrice)}</strong>
              <span>ARS · Precio total<br />Sin abono mensual</span>
            </div>}
            {softwarePrice !== undefined && <LicenseInstallments price={softwarePrice} />}
            <p className="win-included">Licencia de por vida para 1 PC · Instalación y capacitación incluidas</p>
          </div>
          <div className="win-actions">
            {softwarePrice !== undefined && <Link className="win-action win-buy" href="/comprar/software_lifetime">Comprar ahora <ArrowRight size={18} /></Link>}
            <DemoDownloadLink canDownload={canDownloadDemo} />
          </div>
          <p className="win-safe"><ShieldCheck size={17} /> Mercado Pago · Instalación desde Microsoft Store</p>
        </div>
        <div className="win-preview">
          <Image src="/banner/Tienda360_ Pantalla de ventas integral.png" width={1536} height={1024} sizes="(max-width: 920px) 94vw, 620px" preload alt="Venta en Tienda360 con catálogo, medios de cobro y ticket" />
          <a href="#presentacion"><PlayCircle size={23} /> Ver Tienda360 en funcionamiento</a>
        </div>
        <div id="demo" className="win-demo">
          <div><strong>Probalo 3 días gratis</strong><p>Sin tarjeta. Conservá tus datos cuando actives la licencia.</p></div>
          {canDownloadDemo ? <div className="win-login">Usuario <b>{landingConfig.demoUser}</b> Clave <b>{landingConfig.demoPassword}</b></div>
            : <p>Pedí la demo desde acá. Te ayudamos a instalarla en tu PC con Windows 10 u 11.</p>}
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
