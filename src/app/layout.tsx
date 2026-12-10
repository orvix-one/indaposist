import type { Metadata } from "next";
import { Geist_Mono, Libre_Baskerville, Montserrat } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// Tipografías del Branding Kit: Montserrat (secundaria) para la interfaz y Libre Baskerville en lugar de ITC New Baskerville.
const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap" });
const baskerville = Libre_Baskerville({ subsets: ["latin"], variable: "--font-baskerville", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "INDAPO",
  description: "Sistema interno de administración de INDAPO.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-BO" className={`${montserrat.variable} ${baskerville.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
