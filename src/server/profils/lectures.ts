// Lectures des profils. Fonctions serveur ordinaires : ne JAMAIS ajouter "use server" ici
// (les points d'entrée sont dans `actions/`).
//
// Chaque vue est construite champ par champ : jamais de `...ligne`, pour qu'une colonne
// ajoutée à la base ne sorte pas d'elle-même.
import type { Prisma } from "@/generated/prisma/client";
import { normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import type { RoleCommission } from "@/server/projet/constantes";
import { exiger } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";
import {
  COMMISSIONS,
  estCommission,
  nomCommission,
  POLES,
  type CommissionId,
  type PoleId,
} from "@/server/projet/referentiel";

import { estPublic, manquesProfil } from "./completude";
import type { Civilite, ElementRequis } from "./constantes";
import { peutListerIncomplets, peutModifierProfil, peutVoirAnnuaire } from "./droits";
import type { FiltresAnnuaire } from "./validation";

export const COMPTE_INTROUVABLE = "Compte introuvable.";

// Ni adresse de connexion, ni empreinte, ni noms de fichiers.
const CHAMPS_COMPTE = {
  id: true,
  nom: true,
  actif: true,
  appartenances: { select: { commission: true, role: true }, orderBy: { commission: "asc" } },
  profil: {
    select: {
      civilite: true,
      nom: true,
      prenoms: true,
      fonctionComite: true,
      clubRotary: true,
      fonctionClub: true,
      classification: true,
      ville: true,
      biographie: true,
      anneeEntreeRotary: true,
      distinctions: true,
      ordreAffichage: true,
      telephone: true,
      emailContact: true,
      whatsapp: true,
      photoId: true,
      masqueLe: true,
    },
  },
} satisfies Prisma.CompteComiteSelect;

type Compte = Prisma.CompteComiteGetPayload<{ select: typeof CHAMPS_COMPTE }>;

/** Ordre d'affichage (absents à la fin), puis nom, prénoms. */
function comparer(a: Compte, b: Compte): number {
  const ordre = (c: Compte) => c.profil?.ordreAffichage ?? Number.MAX_SAFE_INTEGER;
  const nom = (c: Compte) => c.profil?.nom ?? c.nom;
  return (
    ordre(a) - ordre(b) ||
    nom(a).localeCompare(nom(b), "fr") ||
    (a.profil?.prenoms ?? "").localeCompare(b.profil?.prenoms ?? "", "fr")
  );
}

// --- Site public ---

export interface ProfilPublic {
  civilite: Civilite | null;
  nom: string;
  prenoms: string;
  fonctionComite: string;
  /** Sert à `/api/profils/photo/[photoId]`. */
  photoId: string;
  biographie: string;
  clubRotary: string | null;
  fonctionClub: string | null;
  classification: string | null;
  ville: string | null;
  anneeEntreeRotary: number | null;
  distinctions: string | null;
}

export interface ProfilPublicCommission extends ProfilPublic {
  role: RoleCommission;
}

export interface ProfilsPublics {
  poles: {
    id: PoleId;
    nom: string;
    commissions: { id: CommissionId; nom: string; profils: ProfilPublicCommission[] }[];
  }[];
  sansCommission: ProfilPublic[];
}

function vuePublique(compte: Compte): ProfilPublic {
  const p = compte.profil!;
  return {
    civilite: p.civilite,
    nom: p.nom!,
    prenoms: p.prenoms!,
    fonctionComite: p.fonctionComite!,
    photoId: p.photoId!,
    biographie: p.biographie!,
    clubRotary: p.clubRotary,
    fonctionClub: p.fonctionClub,
    classification: p.classification,
    ville: p.ville,
    anneeEntreeRotary: p.anneeEntreeRotary,
    distinctions: p.distinctions,
  };
}

/** Profils publiés, sans session. La page qui l'appelle doit être rendue dynamiquement. */
export async function lireProfilsPublics(): Promise<ProfilsPublics> {
  const comptes = (
    await db.compteComite.findMany({
      where: { actif: true, profil: { is: { masqueLe: null, photoId: { not: null } } } },
      select: CHAMPS_COMPTE,
    })
  )
    .filter((compte) => estPublic(compte.profil, compte.actif))
    .sort(comparer);

  return {
    poles: POLES.map((pole) => ({
      id: pole.id,
      nom: pole.nom,
      commissions: COMMISSIONS.filter((commission) => commission.pole === pole.id).map(
        ({ id, nom }) => ({
          id,
          nom,
          profils: comptes.flatMap((compte) =>
            compte.appartenances
              .filter((appartenance) => appartenance.commission === id)
              .map(({ role }) => ({ ...vuePublique(compte), role })),
          ),
        }),
      ),
    })),
    sansCommission: comptes
      .filter((compte) => !compte.appartenances.some((a) => estCommission(a.commission)))
      .map(vuePublique),
  };
}

// --- Espace du comité ---

export interface FicheProfil {
  compteId: string;
  /** Nom du compte, seul disponible tant que le profil est vide. */
  nomCompte: string;
  actif: boolean;
  civilite: Civilite | null;
  nom: string | null;
  prenoms: string | null;
  fonctionComite: string | null;
  clubRotary: string | null;
  fonctionClub: string | null;
  classification: string | null;
  ville: string | null;
  biographie: string | null;
  anneeEntreeRotary: number | null;
  distinctions: string | null;
  ordreAffichage: number | null;
  telephone: string | null;
  emailContact: string | null;
  whatsapp: string | null;
  /** Sert à `/api/profils/annuaire/photo/[photoId]`. */
  photoId: string | null;
  commissions: { id: string; nom: string; role: RoleCommission }[];
  complet: boolean;
  manques: ElementRequis[];
  masque: boolean;
  public: boolean;
}

function fiche(compte: Compte): FicheProfil {
  const p = compte.profil;
  const manques = manquesProfil(p);
  return {
    compteId: compte.id,
    nomCompte: compte.nom,
    actif: compte.actif,
    civilite: p?.civilite ?? null,
    nom: p?.nom ?? null,
    prenoms: p?.prenoms ?? null,
    fonctionComite: p?.fonctionComite ?? null,
    clubRotary: p?.clubRotary ?? null,
    fonctionClub: p?.fonctionClub ?? null,
    classification: p?.classification ?? null,
    ville: p?.ville ?? null,
    biographie: p?.biographie ?? null,
    anneeEntreeRotary: p?.anneeEntreeRotary ?? null,
    distinctions: p?.distinctions ?? null,
    ordreAffichage: p?.ordreAffichage ?? null,
    telephone: p?.telephone ?? null,
    emailContact: p?.emailContact ?? null,
    whatsapp: p?.whatsapp ?? null,
    photoId: p?.photoId ?? null,
    commissions: compte.appartenances.map(({ commission, role }) => ({
      id: commission,
      nom: nomCommission(commission),
      role,
    })),
    complet: manques.length === 0,
    manques,
    masque: !!p?.masqueLe,
    public: estPublic(p, compte.actif),
  };
}

async function ficheDe(compteId: string): Promise<{ profil: FicheProfil }> {
  const compte = await db.compteComite.findUnique({
    where: { id: compteId },
    select: CHAMPS_COMPTE,
  });
  if (!compte) throw new ErreurMetier(COMPTE_INTROUVABLE, "compteId");
  return { profil: fiche(compte) };
}

/** Fiche à modifier : la sienne, ou toute fiche pour un administrateur. */
export function lireFiche(compteId: string, profil: Profil) {
  exiger(peutModifierProfil(profil, compteId));
  return ficheDe(compteId);
}

async function comptesActifs(): Promise<Compte[]> {
  const comptes = await db.compteComite.findMany({
    where: { actif: true },
    select: CHAMPS_COMPTE,
  });
  return comptes.sort(comparer);
}

/** Tout compte actif, avec ses coordonnées, profil rempli ou non. */
export async function annuaire(
  { nom, commission, club }: FiltresAnnuaire,
  profil: Profil,
): Promise<{ profils: FicheProfil[] }> {
  exiger(peutVoirAnnuaire(profil));
  const contient = (texte: string, cherche: string) =>
    normaliser(texte).includes(normaliser(cherche));
  const fiches = (await comptesActifs()).map(fiche).filter(
    (f) =>
      // Tous les mots, dans n'importe quel ordre.
      (!nom ||
        nom
          .split(/\s+/)
          .every((mot) =>
            contient(`${f.nom ?? ""} ${f.prenoms ?? ""} ${f.nomCompte}`, mot),
          )) &&
      (!commission || f.commissions.some(({ id }) => id === commission)) &&
      (!club || contient(f.clubRotary ?? "", club)),
  );
  return { profils: fiches };
}

export async function profilsIncomplets(
  profil: Profil,
): Promise<{ profils: FicheProfil[] }> {
  exiger(peutListerIncomplets(profil));
  return { profils: (await comptesActifs()).map(fiche).filter((f) => !f.complet) };
}
