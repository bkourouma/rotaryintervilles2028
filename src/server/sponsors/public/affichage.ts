// Réglage de l'affichage public par un habilité : ce qui est en ligne, retrait, ordre.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import { chargerProfil } from "@/server/projet/profil";

import {
  peutOrdonnerSponsors,
  peutVoirSponsors,
  versProfilSponsoring,
  type ProfilSponsoring,
} from "../droits";
import { ENTREPRISE_INTROUVABLE, exigerGestion } from "../logo";
import { CHAMPS_IMAGE_LOGO, imagePrivee, type ImageLogo } from "../logo/adresses";
import type { Masquage, OrdreAffichage } from "../validation/affichage";
import { nomAffiche, regrouper, type GroupeSponsors } from "./groupes";

/** Sponsor confirmé, vu par un habilité. */
export interface SponsorAffichage {
  entrepriseId: string;
  nom: string;
  /** Adresses réservées aux habilités ; `null` : pas de logo, donc pas affiché. */
  logo: ImageLogo | null;
  /** Logo invisible sur fond blanc ; absent : pas de logo ou non mesuré. */
  logoTresClair?: boolean;
  /** Retiré de l'affichage par un habilité. */
  masquee: boolean;
  /** Visible en ce moment sur le site public. */
  enLigne: boolean;
}

/** Tous les sponsors confirmés, en ligne ou non, dans l'ordre du site public. */
export async function lireAffichage(
  profil: ProfilSponsoring,
): Promise<{
  groupes: GroupeSponsors<SponsorAffichage>[];
  /** `ordonner` : montrer ou non le réordonnancement (administrateur). */
  droits?: { ordonner: boolean };
}> {
  exiger(peutVoirSponsors(profil));
  const entreprises = await db.entreprise.findMany({
    where: { etape: "CONFIRME" },
    select: {
      id: true,
      raisonSociale: true,
      nomPublic: true,
      masqueeDuSite: true,
      ordreAffichage: true,
      logo: { select: { ...CHAMPS_IMAGE_LOGO, tresClair: true } },
      engagement: { select: { format: true } },
    },
  });
  const lignes = entreprises.map((entreprise) => ({
    ...entreprise,
    nom: nomAffiche(entreprise),
    format: entreprise.engagement?.format ?? null,
    ordre: entreprise.ordreAffichage,
  }));
  return {
    droits: { ordonner: peutOrdonnerSponsors(profil) },
    groupes: regrouper(lignes, ({ id, nom, masqueeDuSite, logo }): SponsorAffichage => {
      const image = logo && imagePrivee(id, logo);
      return {
        entrepriseId: id,
        nom,
        logo: image,
        ...(typeof logo?.tresClair === "boolean" && { logoTresClair: logo.tresClair }),
        masquee: masqueeDuSite,
        enLigne: image !== null && !masqueeDuSite,
      };
    }),
  };
}

/** Retire une entreprise du site public, ou l'y remet, sans changer son étape. */
export function changerMasquage(
  profil: ProfilSponsoring,
  { entrepriseId, masquee }: Masquage,
): Promise<object> {
  return db.$transaction(async (tx) => {
    await exigerGestion(tx, profil.id);
    const avant = await tx.entreprise.findUnique({
      where: { id: entrepriseId },
      select: { masqueeDuSite: true },
    });
    if (!avant) throw new ErreurMetier(ENTREPRISE_INTROUVABLE);
    if (avant.masqueeDuSite === masquee) return {};
    await tx.entreprise.update({
      where: { id: entrepriseId },
      data: { masqueeDuSite: masquee },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: masquee ? "SPONSOR_RETIRE_DU_SITE" : "SPONSOR_REMIS_SUR_LE_SITE",
        cible: entrepriseId,
      },
      tx,
    );
    return {};
  });
}

/** Classe les entreprises citées, dans l'ordre donné ; les autres ne changent pas. Administrateur. */
export function ordonner(
  profil: ProfilSponsoring,
  { entrepriseIds }: OrdreAffichage,
): Promise<object> {
  return db.$transaction(async (tx) => {
    await exigerGestion(tx, profil.id);
    const relu = await chargerProfil(profil.id, tx);
    exiger(relu !== null && peutOrdonnerSponsors(versProfilSponsoring(relu)));
    const connues = await tx.entreprise.count({ where: { id: { in: entrepriseIds } } });
    if (connues !== entrepriseIds.length) {
      throw new ErreurMetier(ENTREPRISE_INTROUVABLE, "entrepriseIds");
    }
    for (const [i, id] of entrepriseIds.entries()) {
      await tx.entreprise.update({ where: { id }, data: { ordreAffichage: i + 1 } });
    }
    await journaliser(
      {
        acteur: profil.id,
        action: "SPONSORS_ORDONNES",
        cible: "affichage-public",
        details: `${entrepriseIds.length} entreprise(s)`,
      },
      tx,
    );
    return {};
  });
}
