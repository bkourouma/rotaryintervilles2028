import type { Metadata } from "next";

import { evenement } from "@/content/evenement";

/** Titre et description du site, repris par la racine et par l’accueil. */
export const titreSite = "45e Intervilles Rotary · Daloa 2028";
export const descriptionSite = `${evenement.nom}, à Daloa, en février 2028. ${evenement.signature}.`;

/**
 * Image de l’aperçu de partage : un fichier public, en JPEG non progressif, servi avec sa taille.
 * Les lecteurs d’aperçus les plus stricts (WhatsApp) s’en accommodent mieux que d’une image
 * générée par une route.
 */
export const imagePartage = {
  url: "/partage/intervilles-daloa-2028.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: `${evenement.nom}, Daloa, février 2028. ${evenement.signature}`,
};

/**
 * Métadonnées de l’accueil : celles de la racine, plus l’adresse de la page. Sans `og:url`,
 * WhatsApp n’affiche ni le titre ni l’image de l’aperçu de partage.
 */
export const metadonneesAccueil: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "fr_CI",
    siteName: evenement.nomCourt,
    title: titreSite,
    description: descriptionSite,
    url: "/",
    // Un `openGraph` de page remplace celui de la racine : l’image est redonnée ici.
    images: [imagePartage],
  },
};

/** Métadonnées d’une page vitrine : titre, description, adresse canonique et aperçu de partage. */
export function metadonneesPage({
  titre,
  description,
  chemin,
}: {
  titre: string;
  description: string;
  chemin: `/${string}`;
}): Metadata {
  const titreComplet = `${titre} · Daloa 2028`;
  return {
    title: titreComplet,
    description,
    alternates: { canonical: chemin },
    openGraph: {
      type: "website",
      locale: "fr_CI",
      siteName: evenement.nomCourt,
      title: titreComplet,
      description,
      url: chemin,
      // Un `openGraph` de page remplace celui de la racine : l’image est redonnée ici.
      images: [imagePartage],
    },
  };
}
