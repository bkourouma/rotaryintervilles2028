// LE module des droits sur les profils des membres du comité : aucune autre règle d'accès
// ailleurs. Même principe que `src/server/projet/droits.ts` : `REGLAGES` dit QUI peut faire
// quoi, une fonction par règle.
//
// Fonctions pures. Un compte désactivé n'a aucun droit. `exiger` (refus) se prend dans
// `src/server/projet/droits.ts`. La lecture PUBLIQUE des profils publiés n'a pas de
// session, donc pas de règle ici : elle ne renvoie jamais de coordonnées.
import type { Profil as ProfilProjet } from "@/server/projet/droits";

/**
 * Compte qui agit, à ne pas confondre avec le profil affiché (`ProfilComite`). Aucune
 * habilitation ne compte ici.
 */
export type CompteAgissant = Pick<ProfilProjet, "id" | "role" | "actif">;

/**
 * - TOUT_COMPTE : tout compte actif ;
 * - ADMINISTRATEUR : rôle du compte ;
 * - TITULAIRE : le profil est celui du compte.
 */
type Titre = "TOUT_COMPTE" | "ADMINISTRATEUR" | "TITULAIRE";

export const REGLAGES = {
  /** Champs saisis et photo. */
  modifierProfil: ["ADMINISTRATEUR", "TITULAIRE"],
  /** Retirer un profil du site public, ou l'y remettre. */
  masquerProfil: ["ADMINISTRATEUR"],
  ordonnerProfils: ["ADMINISTRATEUR"],
  /** Annuaire interne, coordonnées comprises. */
  voirAnnuaire: ["TOUT_COMPTE"],
  listerIncomplets: ["ADMINISTRATEUR"],
} as const satisfies Record<string, readonly Titre[]>;

function permis(
  compte: CompteAgissant,
  operation: keyof typeof REGLAGES,
  titulaireId?: string,
): boolean {
  const titres: readonly Titre[] = REGLAGES[operation];
  return (
    compte.actif &&
    titres.some((titre) => {
      switch (titre) {
        case "TOUT_COMPTE":
          return true;
        case "ADMINISTRATEUR":
          return compte.role === "ADMINISTRATEUR";
        case "TITULAIRE":
          return titulaireId === compte.id;
      }
    })
  );
}

/** `titulaireId` : compte dont le profil est modifié (`ProfilComite.compteId`). */
export function peutModifierProfil(compte: CompteAgissant, titulaireId: string): boolean {
  return permis(compte, "modifierProfil", titulaireId);
}

export function peutMasquerProfil(compte: CompteAgissant): boolean {
  return permis(compte, "masquerProfil");
}

export function peutOrdonnerProfils(compte: CompteAgissant): boolean {
  return permis(compte, "ordonnerProfils");
}

export function peutVoirAnnuaire(compte: CompteAgissant): boolean {
  return permis(compte, "voirAnnuaire");
}

export function peutListerIncomplets(compte: CompteAgissant): boolean {
  return permis(compte, "listerIncomplets");
}
