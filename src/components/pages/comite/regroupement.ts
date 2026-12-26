import type { ProfilPublic, ProfilsPublics } from "@/server/profils/lectures";

/** Ce que la page montre d’un membre, et rien d’autre : le reste de la lecture n’en sort pas. */
export interface Fiche {
  /** Identifiant dans la page ; change avec la photo. */
  ancre: string;
  nom: string;
  fonction: string;
  club: string | null;
  photoId: string;
  biographie: string;
  responsable: boolean;
  /** Autres commissions où le membre siège. */
  autresCommissions: string[];
}

/** Rappel d’un membre dont la fiche est dans une autre commission. */
export interface Renvoi {
  ancre: string;
  nom: string;
  photoId: string;
  responsable: boolean;
  commissionDeLaFiche: string;
}

export interface CommissionPresentee {
  nom: string;
  fiches: Fiche[];
  renvois: Renvoi[];
}

export interface PoleSansProfil {
  nom: string;
  /** Rang dans l’organisation : il donne sa couleur au pôle. */
  rang: number;
  commissions: string[];
}

export interface PolePresente {
  ancre: string;
  nom: string;
  rang: number;
  commissions: CommissionPresentee[];
  /** Commissions du pôle où personne n’a encore de profil publié. */
  commissionsSansProfil: string[];
}

export interface Presentation {
  /** Nombre de personnes, chacune comptée une fois. */
  total: number;
  sansCommission: Fiche[];
  poles: PolePresente[];
  polesSansProfil: PoleSansProfil[];
}

const ancreDe = ({ photoId }: ProfilPublic) => `membre-${photoId.slice(0, 12)}`;
const nomDe = ({ prenoms, nom }: ProfilPublic) => `${prenoms} ${nom}`;

const fiche = (
  profil: ProfilPublic,
  responsable = false,
  autresCommissions: string[] = [],
): Fiche => ({
  ancre: ancreDe(profil),
  nom: nomDe(profil),
  fonction: profil.fonctionComite,
  club: profil.clubRotary,
  photoId: profil.photoId,
  biographie: profil.biographie,
  responsable,
  autresCommissions,
});

/** Les responsables d’abord ; sinon l’ordre de la lecture est gardé. */
const responsablesDabord = (a: { responsable: boolean }, b: { responsable: boolean }) =>
  Number(b.responsable) - Number(a.responsable);

/**
 * Une seule fiche par personne : dans la commission dont elle est responsable, à défaut dans
 * la première où elle siège. Ses autres commissions n’ont qu’un renvoi vers cette fiche.
 */
export function presenter({ poles, sansCommission }: ProfilsPublics): Presentation {
  const sieges = new Map<string, { nom: string; responsable: boolean }[]>();
  for (const { nom, profils } of poles.flatMap(({ commissions }) => commissions)) {
    for (const { photoId, role } of profils) {
      const siege = { nom, responsable: role === "RESPONSABLE" };
      sieges.set(photoId, [...(sieges.get(photoId) ?? []), siege]);
    }
  }
  const commissionDeLaFiche = (photoId: string) => {
    const liste = sieges.get(photoId)!;
    return (liste.find(({ responsable }) => responsable) ?? liste[0]).nom;
  };

  const presentes = poles.map((pole, rang) => ({
    ancre: `pole-${pole.id}`,
    nom: pole.nom,
    rang,
    commissions: pole.commissions
      .filter(({ profils }) => profils.length > 0)
      .map(({ nom, profils }): CommissionPresentee => {
        const ici = profils.filter(({ photoId }) => commissionDeLaFiche(photoId) === nom);
        const ailleurs = profils.filter(({ photoId }) => commissionDeLaFiche(photoId) !== nom);
        return {
          nom,
          fiches: ici
            .map((profil) =>
              fiche(
                profil,
                profil.role === "RESPONSABLE",
                sieges
                  .get(profil.photoId)!
                  .map((siege) => siege.nom)
                  .filter((autre) => autre !== nom),
              ),
            )
            .sort(responsablesDabord),
          renvois: ailleurs
            .map((profil) => ({
              ancre: ancreDe(profil),
              nom: nomDe(profil),
              photoId: profil.photoId,
              responsable: profil.role === "RESPONSABLE",
              commissionDeLaFiche: commissionDeLaFiche(profil.photoId),
            }))
            .sort(responsablesDabord),
        };
      }),
    commissionsSansProfil: pole.commissions
      .filter(({ profils }) => profils.length === 0)
      .map(({ nom }) => nom),
  }));

  return {
    total: sieges.size + sansCommission.length,
    sansCommission: sansCommission.map((profil) => fiche(profil)),
    poles: presentes.filter(({ commissions }) => commissions.length > 0),
    polesSansProfil: presentes
      .filter(({ commissions }) => commissions.length === 0)
      .map(({ nom, rang, commissionsSansProfil }) => ({
        nom,
        rang,
        commissions: commissionsSansProfil,
      })),
  };
}
