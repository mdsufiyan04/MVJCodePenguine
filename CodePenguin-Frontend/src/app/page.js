import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Problem from "@/components/Problem";
import Solution from "@/components/Solution";
import Features from "@/components/Features";
import HowItWorks from "@/components/HowItWorks";
import CTASection from "@/components/CTASection";
import Footer from "@/components/Footer";

// Root domain (codepenguin.tech / beta.codepenguin.tech) → landing page.
// Tenant subdomains (mvjce.*) are redirected to /auth/login by middleware.js
// before this page is ever reached.
export default function Home() {
  return (
    <div className="page-wrapper">
      <Navbar />
      <Hero />
      <div className="section-divider" />
      <Problem />
      <div className="section-divider" />
      <Solution />
      <div className="section-divider" />
      <Features />
      <div className="section-divider" />
      <HowItWorks />
      <div className="section-divider" />
      <CTASection />
      <Footer />
    </div>
  );
}
