import { MetaPixel } from "@/components/analytics/meta-pixel";
import { LandingHeader } from "./landing-header";
import { LandingHero, LandingPresentation, type LandingHeroProps } from "./landing-hero";
import { ProductShowcase } from "./product-showcase";
import { BenefitsSection, CommerceTypesSection, StepsSection, SupportSection } from "./landing-sections";
import { TutorialSection } from "./tutorial-section";
import { SocialProof } from "./social-proof";
import { FaqSection } from "./faq-section";
import { ContactSection } from "./contact-section";
import { LandingFooter } from "./landing-footer";
import "./landing.css";

export function LandingPage(offers: LandingHeroProps) {
  return (
    <div className="lp">
      <MetaPixel trackViewContent={false} />
      <LandingHeader />
      <main>
        <LandingHero {...offers} />
        <LandingPresentation />
        <ProductShowcase />
        <BenefitsSection />
        <CommerceTypesSection />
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
