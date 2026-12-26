import type { Metadata } from "next";

import { evenement } from "@/content/evenement";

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
      images: [{ url: "/opengraph-image.jpg" }],
    },
  };
}
