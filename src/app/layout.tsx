import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OptiAI — Precision AI Vision Screening",
  description:
    "Clinical-grade browser-based eyesight screening powered by calibrated physical optics, client-side MediaPipe iris distance tracking, and a Bayesian QUEST adaptive psychophysics engine.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
