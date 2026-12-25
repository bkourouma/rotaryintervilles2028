// Forme des documents rendus par les lectures. Toute requête passe D'ABORD par un filtre
// de droits : ce module ne filtre rien.
import type { Prisma } from "@/generated/prisma/client";
import type { Profil } from "@/server/projet/droits";
import { nomCommission } from "@/server/projet/referentiel";
import { libelleTypeFichier } from "@/server/projet/stockage/types";

import {
  LIBELLE_ESPACE_COMMUN,
  LIBELLES_STATUT_DOCUMENT,
  LIBELLES_VISIBILITE_DOCUMENT,
  type StatutDocument,
  type VisibiliteDocument,
} from "../constantes";
import { peutVoirEspace } from "../droits";

export const CHAMPS_PERSONNE = { id: true, nom: true } as const;

export interface Personne {
  id: string;
  nom: string;
}

export const CHAMPS_VERSION = {
  numero: true,
  note: true,
  restaureeDe: true,
  createdAt: true,
  auteur: { select: CHAMPS_PERSONNE },
  fichier: {
    select: { nomOrigine: true, typeMime: true, tailleOctets: true, empreinte: true },
  },
} satisfies Prisma.VersionDocumentSelect;

export const CHAMPS_RESUME = {
  id: true,
  titre: true,
  description: true,
  commission: true,
  dossierId: true,
  statut: true,
  visibilite: true,
  createdAt: true,
  updatedAt: true,
  auteur: { select: CHAMPS_PERSONNE },
  etiquettes: { select: { libelle: true }, orderBy: { cle: "asc" } },
  versions: { select: CHAMPS_VERSION, orderBy: { numero: "desc" }, take: 1 },
} satisfies Prisma.DocumentSelect;

export type LigneDocument = Prisma.DocumentGetPayload<{ select: typeof CHAMPS_RESUME }>;
export type LigneVersion = Prisma.VersionDocumentGetPayload<{ select: typeof CHAMPS_VERSION }>;

export interface Espace {
  /** `null` : espace commun. */
  commission: string | null;
  nom: string;
}

export const vueEspace = (commission: string | null): Espace => ({
  commission,
  nom: commission === null ? LIBELLE_ESPACE_COMMUN : nomCommission(commission),
});

export interface VueVersion {
  numero: number;
  note: string | null;
  restaureeDe: number | null;
  auteur: Personne;
  le: Date;
  nomFichier: string;
  typeMime: string;
  libelleType: string;
  tailleOctets: number;
  empreinte: string;
  /** Adresse de téléchargement de cette version. */
  url: string;
}

export function vueVersion(documentId: string, version: LigneVersion): VueVersion {
  const { numero, note, restaureeDe, auteur, createdAt, fichier } = version;
  return {
    numero,
    note,
    restaureeDe,
    auteur,
    le: createdAt,
    nomFichier: fichier.nomOrigine,
    typeMime: fichier.typeMime,
    libelleType: libelleTypeFichier(fichier.typeMime),
    tailleOctets: fichier.tailleOctets,
    empreinte: fichier.empreinte,
    url: `/api/documents/${documentId}?version=${numero}`,
  };
}

export interface ResumeDocument {
  id: string;
  titre: string;
  description: string | null;
  espace: Espace;
  /** `null` : à la racine, ou dossier d'un espace que le compte ne parcourt pas. */
  dossierId: string | null;
  auteur: Personne;
  statut: StatutDocument;
  libelleStatut: string;
  visibilite: VisibiliteDocument;
  libelleVisibilite: string;
  etiquettes: string[];
  creeLe: Date;
  modifieLe: Date;
  versionCourante: VueVersion | null;
}

export function resumer(profil: Profil, ligne: LigneDocument): ResumeDocument {
  const { id, titre, description, commission, statut, visibilite, auteur, versions } = ligne;
  return {
    id,
    titre,
    description,
    espace: vueEspace(commission),
    dossierId: peutVoirEspace(profil, { commission }) ? ligne.dossierId : null,
    auteur,
    statut,
    libelleStatut: LIBELLES_STATUT_DOCUMENT[statut],
    visibilite,
    libelleVisibilite: LIBELLES_VISIBILITE_DOCUMENT[visibilite],
    etiquettes: ligne.etiquettes.map(({ libelle }) => libelle),
    creeLe: ligne.createdAt,
    modifieLe: ligne.updatedAt,
    versionCourante: versions[0] ? vueVersion(id, versions[0]) : null,
  };
}
