import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import { BRAND_LOGO } from "@/lib/brand";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Yerusa Traveler's — CRM & Facturación DGII",
  description:
    "Sistema de gestión comercial, túnel de ventas y facturación fiscal dominicana para Yerusa Traveler's.",
  icons: {
    icon: BRAND_LOGO,
    shortcut: BRAND_LOGO,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${inter.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}
