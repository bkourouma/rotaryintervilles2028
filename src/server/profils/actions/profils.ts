"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`, `lectureProjet` ou `avecProfil`.
import { z } from "zod";

import {
  avecProfil,
  ecritureProjet,
  lectureProjet,
  type Resultat,
} from "@/server/projet/action";

import * as lectures from "../lectures";
import * as photo from "../photo";
import * as services from "../services";
import * as schemas from "../validation";

export async function lireMonProfil(): Promise<Resultat<{ profil: lectures.FicheProfil }>> {
  return avecProfil((moi) => lectures.lireFiche(moi.id, moi));
}

export async function lireProfilMembre(
  compteId: unknown,
): Promise<Resultat<{ profil: lectures.FicheProfil }>> {
  return lectureProjet(schemas.compteIdSchema, compteId, lectures.lireFiche, "compteId");
}

export async function lireAnnuaire(
  filtres: unknown = {},
): Promise<Resultat<{ profils: lectures.FicheProfil[] }>> {
  return lectureProjet(schemas.annuaireSchema, filtres, lectures.annuaire);
}

export async function listerProfilsIncomplets(): Promise<
  Resultat<{ profils: lectures.FicheProfil[] }>
> {
  return avecProfil(lectures.profilsIncomplets);
}

export async function modifierMonProfil(entree: unknown): Promise<Resultat> {
  return ecritureProjet(schemas.profilSchema, entree, (saisie, moi) =>
    services.modifierProfil(moi.id, saisie, moi),
  );
}

export async function modifierProfilMembre(entree: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.profilMembreSchema,
    entree,
    ({ compteId, ...saisie }, moi) => services.modifierProfil(compteId, saisie, moi),
  );
}

export async function retirerMaPhoto(): Promise<Resultat> {
  return ecritureProjet(z.undefined(), undefined, (_, moi) =>
    photo.retirerPhoto(moi.id, moi),
  );
}

export async function retirerPhotoMembre(compteId: unknown): Promise<Resultat> {
  return ecritureProjet(schemas.compteIdSchema, compteId, photo.retirerPhoto, "compteId");
}

export async function masquerProfil(compteId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.compteIdSchema,
    compteId,
    (id, moi) => services.definirMasquage(id, true, moi),
    "compteId",
  );
}

export async function reafficherProfil(compteId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.compteIdSchema,
    compteId,
    (id, moi) => services.definirMasquage(id, false, moi),
    "compteId",
  );
}

export async function changerOrdreAffichage(entree: unknown): Promise<Resultat> {
  return ecritureProjet(schemas.ordreSchema, entree, services.ordonnerProfil);
}
