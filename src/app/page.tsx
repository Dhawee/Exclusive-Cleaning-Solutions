import React from "react";
import type { Metadata } from "next";
import { HeroSection } from "@/components/home/HeroSection";
import { TrustStrip } from "@/components/home/TrustStrip";
import { ServicesOverview } from "@/components/home/ServicesOverview";
import { WhyChooseUs } from "@/components/home/WhyChooseUs";
import { HowItWorks } from "@/components/home/HowItWorks";
import { FeaturedBenefits } from "@/components/home/FeaturedBenefits";
import { AboutPreview } from "@/components/home/AboutPreview";
import { Testimonials } from "@/components/home/Testimonials";
import { BristolCoverage } from "@/components/home/BristolCoverage";
import { CallToAction } from "@/components/home/CallToAction";

export const metadata: Metadata = {
  title: "Exclusive Cleaning Solutions | Professional Cleaning in Bristol",
  description:
    "Looking for professional cleaning in Bristol? Explore residential, commercial, deep cleaning, end-of-tenancy, carpet, oven, and short-term rental cleaning services from Exclusive Cleaning Solutions.",
  openGraph: {
    title: "Exclusive Cleaning Solutions | Professional Cleaning Services Bristol",
    description: "Cleaning Beyond Expectations. Professional residential, commercial, and specialist cleaning tailored to Bristol homes and businesses.",
    url: "https://www.exclusivecleaningsolutions.co.uk",
    siteName: "Exclusive Cleaning Solutions",
    locale: "en_GB",
    type: "website"
  }
};

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen">
      <HeroSection />
      <TrustStrip />
      <ServicesOverview />
      <WhyChooseUs />
      <HowItWorks />
      <FeaturedBenefits />
      <AboutPreview />
      <Testimonials />
      <BristolCoverage />
      <CallToAction />
    </div>
  );
}
