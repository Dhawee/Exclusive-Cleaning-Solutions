import type { Metadata } from "next";
import { Poppins, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { CookieBanner } from "@/components/layout/CookieBanner";
import { BRAND_DETAILS } from "@/lib/services-data";

const poppins = Poppins({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap"
});

const plusJakarta = Plus_Jakarta_Sans({
  weight: ["500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap"
});

export const metadata: Metadata = {
  metadataBase: new URL(BRAND_DETAILS.websiteUrl),
  title: {
    default: "Exclusive Cleaning Solutions | Professional Cleaning in Bristol",
    template: "%s | Exclusive Cleaning Solutions"
  },
  description:
    "Exclusive Cleaning Solutions delivers premium residential, commercial, deep cleaning, end-of-tenancy, carpet, oven, and short-term rental cleaning in Bristol. Cleaning Beyond Expectations.",
  keywords: [
    "Cleaning services in Bristol",
    "Domestic cleaning Bristol",
    "Commercial cleaning Bristol",
    "Deep cleaning Bristol",
    "End of tenancy cleaning Bristol",
    "Airbnb cleaning Bristol",
    "Carpet cleaning Bristol",
    "Oven cleaning Bristol",
    "Ironing services Bristol",
    "Bristol BS16 cleaner",
    "Exclusive Cleaning Solutions"
  ],
  authors: [{ name: "Exclusive Cleaning Solutions" }],
  creator: "Exclusive Cleaning Solutions",
  publisher: "Exclusive Cleaning Solutions",
  formatDetection: {
    email: true,
    address: true,
    telephone: true
  },
  openGraph: {
    title: "Exclusive Cleaning Solutions | Cleaning Beyond Expectations",
    description: "Delivering exceptional cleaning standards, reliable service, and peace of mind across Bristol homes and commercial premises.",
    url: BRAND_DETAILS.websiteUrl,
    siteName: BRAND_DETAILS.name,
    locale: "en_GB",
    type: "website",
    images: [
      {
        url: "/images/logo/exclusive-logo.png",
        width: 1200,
        height: 630,
        alt: "Exclusive Cleaning Solutions Logo"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Exclusive Cleaning Solutions | Bristol Cleaning Services",
    description: "Cleaning Beyond Expectations. Professional residential and commercial cleaning across Bristol.",
    images: ["/images/logo/exclusive-logo.png"]
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1
    }
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Schema.org Structured Data
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CleaningService",
    "name": BRAND_DETAILS.name,
    "image": `${BRAND_DETAILS.websiteUrl}/images/logo/exclusive-logo.png`,
    "@id": BRAND_DETAILS.websiteUrl,
    "url": BRAND_DETAILS.websiteUrl,
    "telephone": BRAND_DETAILS.phoneRaw,
    "email": BRAND_DETAILS.email,
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "195 Long Down Avenue",
      "addressLocality": "Bristol",
      "postalCode": "BS16 1GE",
      "addressCountry": "GB"
    },
    "geo": {
      "@type": "GeoCoordinates",
      "latitude": 51.5028,
      "longitude": -2.5298
    },
    "openingHoursSpecification": [
      {
        "@type": "OpeningHoursSpecification",
        "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        "opens": "08:00",
        "closes": "18:30"
      },
      {
        "@type": "OpeningHoursSpecification",
        "dayOfWeek": ["Saturday"],
        "opens": "09:00",
        "closes": "16:00"
      }
    ],
    "areaServed": [
      { "@type": "City", "name": "Bristol" },
      { "@type": "AdministrativeArea", "name": "South Gloucestershire" }
    ],
    "slogan": BRAND_DETAILS.slogan,
    "priceRange": "$$"
  };

  return (
    <html
      lang="en-GB"
      className={`${poppins.variable} ${plusJakarta.variable} scroll-smooth antialiased`}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-screen flex flex-col bg-white text-slate-800 font-sans selection:bg-[#28ABE3]/30 selection:text-[#102B4E]">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
        <CookieBanner />
      </body>
    </html>
  );
}
