import { landingConfig, whatsappUrl } from "@/lib/landing-config";
import { MessageCircle, Tag } from "lucide-react";
import Image from "next/image";
import { SavingsCalculator } from "./savings-calculator";
import { TrackedLink } from "./tracked-link";

const benefits = [
  ["01", "Vendés más rápido", "Escaneás el código de barras y el producto se agrega solo. También podés dejar una venta en espera, seguir atendiendo a otra persona y retomarla más tarde."],
  ["02", "Cargás tus productos como prefieras", "Tenés 350.000 productos precargados y Carga Rápida. Si ya llevás tus productos en Excel, descargás nuestra plantilla, la completás con tus datos y la importás al sistema."],
  ["03", "El stock se ordena solo", "Cada venta descuenta del inventario. Sabés qué reponer antes de quedarte sin nada."],
  ["04", "La caja cierra clara", "Ingresos, egresos y movimientos del día en un mismo lugar, con reportes de ventas y costos."],
  ["05", "Facturás en regla", "Facturación electrónica ARCA integrada y cobros con QR desde el mismo sistema."],
  ["06", "Funciona con tu equipo", "Compatible con lectores de códigos y balanzas habituales. El hardware se compra por separado."],
] as const;

export function BenefitsSection() {
  return <section className="lp-section" id="beneficios"><div className="lp-wrap"><div className="lp-heading"><p className="lp-kicker">Menos vueltas detrás del mostrador</p><h2>Lo que cambia en tu día a día</h2></div><div className="lp-benefit-grid">{benefits.map(([number, title, body]) => <article key={number}><span>{number}</span><h3>{title}</h3><p>{body}</p></article>)}</div></div></section>;
}

export function StepsSection() {
  const steps = [["Descargá el instalador", "Abrilo en tu PC con Windows y seguí los pasos. No necesitás tarjeta para comenzar."], ["Probalo con tu comercio", "Usá Tienda360 durante 3 días con todas sus funciones y cargá información real de tu negocio."], ["Activá una sola vez", "Si te sirve, comprás la licencia definitiva y continuás trabajando con todo lo que ya cargaste."]] as const;
  return <section className="lp-section lp-dark" id="como"><div className="lp-wrap"><div className="lp-heading"><p className="lp-kicker">Primero probalo. Después decidí.</p><h2>De la descarga a tu primera venta</h2><p>Un proceso simple, con acompañamiento si lo necesitás.</p></div><ol className="lp-steps">{steps.map(([title, body], index) => <li key={title}><span>{index + 1}</span><h3>{title}</h3><p>{body}</p></li>)}</ol></div></section>;
}

export function SupportSection() {
  return <section className="lp-section lp-support"><div className="lp-wrap lp-split"><div><p className="lp-kicker">Personas del otro lado</p><h2>¿Nunca usaste un sistema así? Te acompañamos</h2><p className="lp-lead-small">Si no tenés experiencia o te da miedo que sea difícil, es normal. No tenés que aprenderlo solo ni de un día para el otro.</p><TrackedLink className="lp-button lp-button-outline" href={whatsappUrl("Hola, necesito ayuda para empezar con Tienda360.")} target="_blank" rel="noopener noreferrer" event="whatsapp_clicked" location="support">Hablar con soporte</TrackedLink></div><ul className="lp-support-list"><li>Soporte técnico por WhatsApp de lunes a viernes de 9 a 18 h</li><li>Te ayudamos de forma remota si algo no te sale</li><li>Instalamos, configuramos y te capacitamos con tu comercio en marcha</li><li>Empezás con lo mínimo: productos precargados y Carga Rápida</li><li>Videos tutoriales paso a paso para repasar cuando quieras</li></ul></div></section>;
}

const commerceTypes = [
  {
    label: "Kiosco",
    img: "/clientes/WhatsApp%20Image%202026-09-15%20at%2011.09.44.jpeg",
    desc: "Cobrá rápido, escaneá y registrá cada venta al instante.",
  },
  {
    label: "Almacén",
    img: "/clientes/WhatsApp%20Image%202026-09-15%20at%2012.20.33.jpeg",
    desc: "Stock bajo control, reportes de caja y facturación ARCA.",
  },
  {
    label: "Minimercado",
    img: "/clientes/WhatsApp%20Image%202026-09-15%20at%2012.20.32.jpeg",
    desc: "Múltiples cajeros, control de inventario y carga masiva.",
  },
] as const;

export function CommerceTypesSection() {
  return (
    <section className="lp-section lp-dark lp-commerce-types" id="rubros">
      <div className="lp-wrap">
        <div className="lp-heading lp-center">
          <p className="lp-kicker">Tu rubro, nuestro sistema</p>
          <h2>Para kioscos, almacenes, minimercados y más</h2>
          <p>Tienda360 se adapta al día a día de tu comercio, sin configuraciones raras ni tecnicismos.</p>
        </div>
        <div className="lp-commerce-banner">
          <Image
            src="/Comercios%20para%20cada%20rubro.png"
            alt="Tienda360 para kioscos, almacenes, minimercados, autoservicios, dietéticas, pet shops, ferreterías y más"
            width={2048}
            height={768}
            sizes="100vw"
            priority={false}
          />
        </div>
        <div className="lp-commerce-types-grid">
          {commerceTypes.map(({ label, img, desc }) => (
            <div key={label} className="lp-commerce-type-card">
              <div className="lp-commerce-type-img">
                <Image src={img} alt={`${label} con Tienda360`} fill sizes="(max-width: 700px) calc(100vw - 28px), 380px" style={{ objectFit: "cover" }} />
                <div className="lp-commerce-type-overlay">
                  <span>{label}</span>
                  <p>{desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="lp-center" style={{ marginTop: 36 }}>
          <a href="/etiquetas" className="lp-etiquetas-cta">
            <Tag aria-hidden="true" />
            Imprimí etiquetas de góndola gratis →
          </a>
        </div>
      </div>
    </section>
  );
}

export function PricingSection() {
  return <section className="lp-section lp-pricing" id="precio"><div className="lp-wrap lp-price-grid"><div><p className="lp-kicker">Licencia definitiva</p><h2>Un pago, sin sorpresas todos los meses</h2><SavingsCalculator /></div><article className="lp-price-card"><p>Tienda360 para Windows</p><div><strong>$50.000</strong><span>pago único</span></div><ul><li>Licencia definitiva</li><li>Instalación y configuración online</li><li>Capacitación para empezar</li><li>Soporte remoto y actualizaciones</li></ul><a className="lp-button lp-purchase-meli" href={landingConfig.marketplaceUrl} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />Aprovechá la oferta</a><small>Compra protegida por Mercado Libre.</small></article></div></section>;
}
