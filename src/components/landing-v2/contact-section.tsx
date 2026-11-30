import { ContactForm } from "./contact-form";

export function ContactSection() {
  return (
    <>
      <section className="lp-section lp-contact" id="contacto">
        <div className="lp-wrap lp-contact-grid">
          <div>
            <h2>¿Tenés dudas sobre Tienda360?</h2>
            <p>Contanos qué necesitás para tu comercio. El soporte técnico atiende de lunes a viernes de 9 a 18 h.</p>
          </div>
          <ContactForm />
        </div>
      </section>
      <section className="lp-final">
        <div className="lp-wrap">
          <h2>Empezá con Tienda360</h2>
          <div className="lp-actions">
            <a className="lp-button" href="#precio">Ver opciones y precios</a>
          </div>
        </div>
      </section>
    </>
  );
}
