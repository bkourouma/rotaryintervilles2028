// Liste d’administration des profils. Module pur.
import type { FicheProfil } from "@/server/profils/lectures";

/** Les profils actifs en deux parts, sans doublon ; l’ordre du serveur est gardé. */
export function repartir(profils: readonly FicheProfil[]) {
  return {
    incomplets: profils.filter((fiche) => !fiche.complet),
    complets: profils.filter((fiche) => fiche.complet),
  };
}

/**
 * Masquer n’a de sens (et n’est accepté par le serveur) que si un profil existe. La fiche ne
 * le dit pas : au moins une information enregistrée l’atteste.
 */
export function aUnProfil(fiche: FicheProfil): boolean {
  return (
    fiche.masque ||
    [
      fiche.civilite,
      fiche.nom,
      fiche.prenoms,
      fiche.fonctionComite,
      fiche.clubRotary,
      fiche.fonctionClub,
      fiche.classification,
      fiche.ville,
      fiche.biographie,
      fiche.anneeEntreeRotary,
      fiche.distinctions,
      fiche.ordreAffichage,
      fiche.telephone,
      fiche.emailContact,
      fiche.whatsapp,
      fiche.photoId,
    ].some((valeur) => valeur !== null)
  );
}
