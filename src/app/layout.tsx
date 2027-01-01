import type { Metadata, Viewport } from "next";
import {
  Inter,
  Noto_Sans_Devanagari,
  Noto_Sans_Telugu,
  Space_Grotesk,
} from "next/font/google";
import { CommandPalette } from "@/components/CommandPalette";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import { SpatialProvider } from "@/lib/three/SpatialProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const notoSansTelugu = Noto_Sans_Telugu({
  subsets: ["telugu", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-telugu",
  display: "swap",
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

const SITE_URL = "https://opti-ai-vision.netlify.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "OptiAI — Precision 3D AI Vision Screening",
  description:
    "Clinical-grade browser-based eyesight screening with Bayesian QUEST adaptive psychophysics, interactive 3D eye refraction lab, live blink-rate coach, and English/Telugu support.",
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    title: "OptiAI — Precision 3D AI Vision Screening",
    description:
      "Check your eyes privately in your browser with calibrated optics, 3D refraction modeling, Phone-as-Remote, and instant doctor-ready PDF summaries.",
    siteName: "OptiAI",
    images: [
      {
        url: "/og-optiai.png",
        width: 1200,
        height: 630,
        alt: "OptiAI — 3D AI Vision Screening preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "OptiAI — Precision 3D AI Vision Screening",
    description:
      "Calibrated optics, Bayesian QUEST psychophysics, 3D Eye Refraction Lab, and live Eye Coach — 100% private in your browser.",
    images: ["/og-optiai.png"],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "OptiAI",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#03050C",
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "OptiAI",
  url: SITE_URL,
  applicationCategory: "HealthApplication",
  operatingSystem: "Any (Modern Browser)",
  description:
    "Clinical-grade browser-based AI vision screening estimate powered by calibrated physical optics, client-side MediaPipe iris distance tracking, Bayesian QUEST, and interactive 3D eye optics.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${notoSansTelugu.variable} ${notoSansDevanagari.variable}`}
    >
      <body className="min-h-screen bg-[#03050C] text-[#F8FAFC] antialiased selection:bg-[#E2C275]/25 selection:text-[#F8FAFC]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <PwaRegistrar />
        <SpatialProvider>
          <LanguageProvider>
            {children}
            <CommandPalette />
          </LanguageProvider>
        </SpatialProvider>
      </body>
    </html>
  );
}
