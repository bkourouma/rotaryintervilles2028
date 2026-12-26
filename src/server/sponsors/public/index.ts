// SEULE lecture du module ouverte sans session : les sponsors publics et leurs logos.
// Ne jamais ajouter "use server" ici, ni un champ à `SponsorPublic` sans décision du client :
// montants, contacts, notes, étapes et identifiants d'entreprise sont confidentiels.
//
// Aucun cache : un changement d'étape, de logo ou d'affichage se voit à la lecture suivante.
// La page qui appelle doit donc être rendue à chaque demande.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

import {
  CHAMPS_IMAGE_LOGO,
  choisirDeclinaison,
  imagePublique,
  type ImageLogo,
} from "../logo/adresses";
import { nomAffiche, regrouper, type FormatSponsor, type GroupeSponsors } from "./groupes";

export type { ImageLogo } from "../logo/adresses";
export type { FormatSponsor, GroupeSponsors } from "./groupes";

/** Tout ce que le public peut savoir d'un sponsor. */
export interface SponsorPublic {
  nom: string;
  logo: ImageLogo;
  /** Logo invisible sur la plaque blanche ; absent : non mesuré. */
  logoTresClair?: boolean;
  siteWeb: string | null;
  format: FormatSponsor | null;
}

/** LA définition d'un sponsor public, pour la liste comme pour les logos. */
const SPONSOR_PUBLIC = {
  etape: "CONFIRME",
  masqueeDuSite: false,
  logo: { isNot: null },
} satisfies Prisma.EntrepriseWhereInput;

/**
 * Adresse sûre à mettre dans un lien, ou `null`. Déjà contrôlée à la saisie : ce second
 * contrôle évite qu'une valeur entrée autrement devienne un lien `javascript:`.
 */
function lienSur(siteWeb: string | null): string | null {
  if (!siteWeb || !URL.canParse(siteWeb)) return null;
  const { protocol, username, password, href } = new URL(siteWeb);
  const sur = ["http:", "https:"].includes(protocol) && !username && !password;
  return sur ? href : null;
}

/** Sponsors confirmés, avec logo et non retirés de l'affichage, regroupés par format. */
export async function lireSponsorsPublics(): Promise<GroupeSponsors<SponsorPublic>[]> {
  const entreprises = await db.entreprise.findMany({
    where: SPONSOR_PUBLIC,
    select: {
      raisonSociale: true,
      nomPublic: true,
      siteWeb: true,
      ordreAffichage: true,
      logo: { select: { ...CHAMPS_IMAGE_LOGO, tresClair: true } },
      engagement: { select: { format: true } },
    },
  });
  const lignes = entreprises.flatMap(({ logo, engagement, siteWeb, ordreAffichage, ...noms }) => {
    const image = logo && imagePublique(logo);
    if (!image) return [];
    return [
      {
        nom: nomAffiche(noms),
        logo: image,
        tresClair: logo.tresClair,
        siteWeb: lienSur(siteWeb),
        format: engagement?.format ?? null,
        ordre: ordreAffichage,
      },
    ];
  });
  return regrouper(
    lignes,
    ({ nom, logo, tresClair, siteWeb }, format): SponsorPublic => ({
      nom,
      logo,
      ...(tresClair !== null && { logoTresClair: tresClair }),
      siteWeb,
      format,
    }),
  );
}

/** Fichier d'un logo public, ou `null` : absent, retiré ou sponsor non public. */
export async function fichierPublic(
  logoId: string,
  taille: string | null,
): Promise<string | null> {
  const logo = await db.logoSponsor.findFirst({
    where: { id: logoId, entreprise: SPONSOR_PUBLIC },
    select: { declinaisons: true },
  });
  return choisirDeclinaison(logo?.declinaisons ?? [], taille)?.nomStockage ?? null;
}
