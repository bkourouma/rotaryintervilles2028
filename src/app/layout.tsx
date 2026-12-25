import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import "@/styles/tokens.css";
import "@/styles/base.css";

export const metadata: Metadata = {
  title: "45e Intervilles Rotary · Daloa 2028",
  description:
    "45e Réunion Intervilles des Clubs Rotary de Côte d’Ivoire, à Daloa, en février 2028.",
};

// Mobile d’abord : largeur de l’appareil, zoom laissé libre.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
