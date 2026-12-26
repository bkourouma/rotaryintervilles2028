import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { CSSProperties, ReactNode } from "react";

import {
  descriptionSite as description,
  imagePartage,
  titreSite as titre,
} from "@/components/pages/metadonnees";
import { evenement } from "@/content/evenement";

import "@/styles/tokens.css";
import "@/styles/base.css";

// Une seule famille, servie par le projet (fichiers et licence dans ./fonts) : la compilation
// ne dépend d’aucun réseau. Deux appels, car les plages unicode diffèrent d’un fichier à l’autre.
// Next n’a pas les mesures de cette police : le repli calé est dans base.css.
const policeLatine = localFont({
  src: "./fonts/special-gothic-latin.woff2",
  weight: "400 700",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "75% 125%" },
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+131, U+152-153, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+304, U+308, U+329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

// Caractères rares : chargés à la demande seulement.
const policeLatineEtendue = localFont({
  src: "./fonts/special-gothic-latin-ext.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "75% 125%" },
    {
      prop: "unicode-range",
      value:
        "U+100-2BA, U+2BD-2C5, U+2C7-2CC, U+2CE-2D7, U+2DD-2FF, U+304, U+308, U+329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const stylePolice = {
  "--police-projet": `${policeLatine.style.fontFamily}, ${policeLatineEtendue.style.fontFamily}`,
} as CSSProperties;

// Adresse publique du site, à fournir au déploiement (voir SITE_URL).
const adresse = process.env.SITE_URL;

export const metadata: Metadata = {
  metadataBase: adresse ? new URL(adresse) : undefined,
  title: titre,
  description,
  openGraph: {
    type: "website",
    locale: "fr_CI",
    siteName: evenement.nomCourt,
    title: titre,
    description,
    images: [imagePartage],
  },
  twitter: { card: "summary_large_image" },
};

// Mobile d’abord : largeur de l’appareil, zoom laissé libre.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F5F1E4",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" style={stylePolice} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
