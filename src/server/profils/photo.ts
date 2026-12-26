// Enregistrement et retrait d'une photo. Les fichiers sont effacés APRÈS la validation en
// base ; les nouveaux le sont si l'écriture en base échoue.
import { randomBytes } from "node:crypto";

import { db } from "@/server/db";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";
import { effacerFichier, obtenirStockage } from "@/server/projet/stockage";

import { estPublic } from "./completude";
import { TAILLES_PHOTO } from "./constantes";
import { peutModifierProfil } from "./droits";
import { traiterPhoto } from "./image";
import { compteCible } from "./services";
import { rafraichirSite } from "./site";

interface Fichiers {
  photo160: string | null;
  photo480: string | null;
  photo960: string | null;
}

async function effacer(noms: (string | null | undefined)[]): Promise<void> {
  await Promise.all(noms.map((nom) => nom && effacerFichier(nom)));
}

const nomsDe = (fichiers: Fichiers | null) => [
  fichiers?.photo160,
  fichiers?.photo480,
  fichiers?.photo960,
];

export async function enregistrerPhoto(
  compteId: string,
  contenu: Uint8Array,
  profil: Profil,
): Promise<{ photoId: string }> {
  exiger(peutModifierProfil(profil, compteId));
  const declinaisons = await traiterPhoto(contenu);
  const ecrits: string[] = [];
  const photoId = randomBytes(16).toString("hex");
  let resultat;
  try {
    for (const taille of TAILLES_PHOTO) {
      const nom = randomBytes(16).toString("hex");
      await obtenirStockage().ecrire(nom, declinaisons[taille]);
      ecrits.push(nom);
    }
    const [photo160, photo480, photo960] = ecrits;
    const data = { photoId, photo160, photo480, photo960 };
    resultat = await db.$transaction(async (tx) => {
      const { actif, profil: avant } = await compteCible(tx, compteId);
      const apres = await tx.profilComite.upsert({
        where: { compteId },
        create: { ...data, compteId },
        update: data,
      });
      await journaliser(
        { acteur: profil.id, action: "PROFIL_PHOTO_CHANGEE", cible: compteId },
        tx,
      );
      return {
        anciens: nomsDe(avant),
        avant: estPublic(avant, actif),
        apres: estPublic(apres, actif),
      };
    });
  } catch (erreur) {
    await effacer(ecrits);
    throw erreur;
  }
  await effacer(resultat.anciens);
  rafraichirSite(resultat.avant, resultat.apres);
  return { photoId };
}

export async function retirerPhoto(compteId: string, profil: Profil): Promise<object> {
  exiger(peutModifierProfil(profil, compteId));
  const resultat = await db.$transaction(async (tx) => {
    const { actif, profil: avant } = await compteCible(tx, compteId);
    if (!avant?.photoId) return null;
    await tx.profilComite.update({
      where: { compteId },
      data: { photoId: null, photo160: null, photo480: null, photo960: null },
    });
    await journaliser(
      { acteur: profil.id, action: "PROFIL_PHOTO_RETIREE", cible: compteId },
      tx,
    );
    return { anciens: nomsDe(avant), avant: estPublic(avant, actif) };
  });
  if (resultat) {
    await effacer(resultat.anciens);
    rafraichirSite(resultat.avant, false);
  }
  return {};
}
