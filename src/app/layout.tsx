import type { Metadata, Viewport } from "next";
import { Noto_Sans_Telugu } from "next/font/google";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import { SpatialProvider } from "@/lib/three/SpatialProvider";
import "./globals.css";

const notoSansTelugu = Noto_Sans_Telugu({
  subsets: ["telugu", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-telugu",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OptiAI — Precision AI Vision Screening",
  description:
    "Clinical-grade browser-based eyesight screening powered by calibrated physical optics, client-side MediaPipe iris distance tracking, and a Bayesian QUEST adaptive psychophysics engine.",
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
  themeColor: "#0B132B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={notoSansTelugu.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <PwaRegistrar />
        <SpatialProvider>
          <LanguageProvider>{children}</LanguageProvider>
        </SpatialProvider>
      </body>
    </html>
  );
}
