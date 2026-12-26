// Écritures des profils (la photo est dans `photo.ts`). Le journal d'audit ne reprend
// jamais de valeur saisie : seulement des noms de champs.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";

import { estPublic } from "./completude";
import { peutMasquerProfil, peutModifierProfil, peutOrdonnerProfils } from "./droits";
import { COMPTE_INTROUVABLE } from "./lectures";
import { rafraichirSite } from "./site";
import type { SaisieProfil } from "./validation";

export const PROFIL_ABSENT = "Ce compte n’a pas encore de profil.";

/** Compte visé et son profil, lus dans la transaction. */
export async function compteCible(tx: Prisma.TransactionClient, id: string) {
  const compte = await tx.compteComite.findUnique({
    where: { id },
    select: { actif: true, profil: true },
  });
  if (!compte) throw new ErreurMetier(COMPTE_INTROUVABLE, "compteId");
  return compte;
}

export async function modifierProfil(
  compteId: string,
  saisie: SaisieProfil,
  profil: Profil,
): Promise<object> {
  exiger(peutModifierProfil(profil, compteId));
  const etat = await db.$transaction(async (tx) => {
    const { actif, profil: avant } = await compteCible(tx, compteId);
    // Seuls les champs fournis et différents sont écrits.
    const champs = (Object.keys(saisie) as (keyof SaisieProfil)[]).filter(
      (champ) => saisie[champ] !== undefined && saisie[champ] !== (avant?.[champ] ?? null),
    );
    if (champs.length === 0) return null;
    const data = Object.fromEntries(champs.map((champ) => [champ, saisie[champ]]));
    const apres = await tx.profilComite.upsert({
      where: { compteId },
      create: { ...data, compteId },
      update: data,
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "PROFIL_MODIFIE",
        cible: compteId,
        details: champs.join(", "),
      },
      tx,
    );
    return [estPublic(avant, actif), estPublic(apres, actif)] as const;
  });
  if (etat) rafraichirSite(...etat);
  return {};
}

/** Sans effet, ni trace, si le profil est déjà dans l'état demandé. */
export async function definirMasquage(
  compteId: string,
  masque: boolean,
  profil: Profil,
): Promise<object> {
  exiger(peutMasquerProfil(profil));
  const etat = await db.$transaction(async (tx) => {
    const { actif, profil: avant } = await compteCible(tx, compteId);
    if (!avant) throw new ErreurMetier(PROFIL_ABSENT, "compteId");
    if (!!avant.masqueLe === masque) return null;
    const apres = await tx.profilComite.update({
      where: { compteId },
      data: {
        masqueLe: masque ? new Date() : null,
        masqueParId: masque ? profil.id : null,
      },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: masque ? "PROFIL_MASQUE" : "PROFIL_REAFFICHE",
        cible: compteId,
      },
      tx,
    );
    return [estPublic(avant, actif), estPublic(apres, actif)] as const;
  });
  if (etat) rafraichirSite(...etat);
  return {};
}

export async function ordonnerProfil(
  { compteId, ordre }: { compteId: string; ordre: number | null },
  profil: Profil,
): Promise<object> {
  exiger(peutOrdonnerProfils(profil));
  const visible = await db.$transaction(async (tx) => {
    const { actif, profil: avant } = await compteCible(tx, compteId);
    if ((avant?.ordreAffichage ?? null) === ordre) return false;
    const apres = await tx.profilComite.upsert({
      where: { compteId },
      create: { compteId, ordreAffichage: ordre },
      update: { ordreAffichage: ordre },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "PROFIL_ORDRE_MODIFIE",
        cible: compteId,
        details: ordre === null ? "sans ordre" : String(ordre),
      },
      tx,
    );
    return estPublic(apres, actif);
  });
  rafraichirSite(visible, visible);
  return {};
}
