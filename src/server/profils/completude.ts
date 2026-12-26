// Complétude et publication, calculées à la lecture : rien n'est enregistré. Module pur.
import { LONGUEUR_MIN_BIOGRAPHIE, type ElementRequis } from "./constantes";

export interface ProfilEvaluable {
  nom: string | null;
  prenoms: string | null;
  fonctionComite: string | null;
  biographie: string | null;
  photoId: string | null;
}

/** Ce qui manque pour que le profil soit complet ; vide s'il l'est. */
export function manquesProfil(profil: ProfilEvaluable | null): ElementRequis[] {
  const presents: Record<ElementRequis, boolean> = {
    nom: !!profil?.nom,
    prenoms: !!profil?.prenoms,
    fonctionComite: !!profil?.fonctionComite,
    photo: !!profil?.photoId,
    // Par caractères, et non par unités UTF-16.
    biographie: [...(profil?.biographie ?? "")].length >= LONGUEUR_MIN_BIOGRAPHIE,
  };
  return (Object.keys(presents) as ElementRequis[]).filter((element) => !presents[element]);
}

/** Public : complet, compte actif et non masqué. */
export function estPublic(
  profil: (ProfilEvaluable & { masqueLe: Date | null }) | null,
  compteActif: boolean,
): boolean {
  return (
    compteActif && !!profil && !profil.masqueLe && manquesProfil(profil).length === 0
  );
}
