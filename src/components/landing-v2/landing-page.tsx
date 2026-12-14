import { MetaPixel } from "@/components/analytics/meta-pixel";
import { LandingHeader } from "./landing-header";
import { LandingHero, LandingPresentation, type LandingHeroProps } from "./landing-hero";
import { ProductShowcase } from "./product-showcase";
import { BenefitsSection, StepsSection, SupportSection } from "./landing-sections";
import { TutorialSection } from "./tutorial-section";
import { SocialProof } from "./social-proof";
import { FaqSection } from "./faq-section";
import { ContactSection } from "./contact-section";
import { LandingFooter } from "./landing-footer";
import "./landing.css";
import "./windows.css";

export function LandingPage(offers: LandingHeroProps) {
  return (
    <div className="lp">
      <MetaPixel trackViewContent={offers.softwarePrice !== undefined} contentName="Tienda360 para Windows" contentId="software_lifetime" value={offers.softwarePrice} />
      <LandingHeader />
      <main>
        <LandingHero {...offers} />
        <ProductShowcase />
        <section className="lp-section" id="compra">
          <div className="lp-wrap">
            <div className="lp-heading"><h2>¿Qué pasa cuando comprás?</h2></div>
            <ol className="win-trust">
              <li><strong>Pagás con Mercado Pago</strong>Elegí un pago o hasta 3 cuotas sin interés con tarjetas habilitadas. Sin renovaciones.</li>
              <li><strong>Recibís el enlace</strong>Al acreditarse el pago, vas a ver el acceso en pantalla. También te enviamos el enlace por email.</li>
              <li><strong>Instalás desde Microsoft Store</strong>Hacé clic en Instalar desde Windows. Si necesitás ayuda, te acompañamos por WhatsApp de lunes a sábado de 10 a 18 h.</li>
            </ol>
          </div>
        </section>
        <LandingPresentation />
        <BenefitsSection />

        <StepsSection />
        <SupportSection />
        <TutorialSection />
        <SocialProof />
        <FaqSection />
        <ContactSection />
      </main>
      <LandingFooter />
    </div>
  );
}
