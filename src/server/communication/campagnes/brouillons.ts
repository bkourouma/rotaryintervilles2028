// Brouillons : création et modification.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger, exigerVisible } from "@/server/projet/droits";

import type { CanalMessage, CategorieMessage, ModeWhatsApp } from "../constantes";
import {
  cibleDroits,
  peutEcrire,
  peutGererCampagne,
  peutUtiliserModeles,
  peutVoirCampagne,
  type Profil,
} from "../droits";
import type { CibleAudience } from "../validation/audiences";
import type { CreationCampagne, ModificationCampagne } from "../validation/campagnes";
import { MESSAGES_CAMPAGNE } from "./messages";

interface Contenu {
  nom: string;
  cible: CibleAudience;
  canal: CanalMessage;
  categorie: CategorieMessage;
  corps: string;
  objet?: string | null;
  modeWhatsApp?: ModeWhatsApp | null;
  modeleMetaNom?: string | null;
  modeleMetaLangue?: string | null;
}

/** Colonnes enregistrées. Ce qui ne concerne pas le canal est effacé. */
function colonnes(contenu: Contenu) {
  const { nom, cible, canal, categorie, corps } = contenu;
  const courriel = canal === "EMAIL";
  if (courriel && !contenu.objet) {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.CHAMP_OBLIGATOIRE, "objet");
  }
  return {
    nom,
    canal,
    categorie,
    corps,
    objet: courriel ? contenu.objet : null,
    // Le mode par lien est le défaut : rien ne part sans un geste du comité.
    modeWhatsApp: courriel ? null : (contenu.modeWhatsApp ?? "LIEN"),
    modeleMetaNom: courriel ? null : (contenu.modeleMetaNom ?? null),
    modeleMetaLangue: courriel ? null : (contenu.modeleMetaLangue ?? null),
    filtres: cible as unknown as Prisma.InputJsonValue,
    ...cibleDroits(cible),
  };
}

export async function creerBrouillon(
  donnees: CreationCampagne,
  profil: Profil,
): Promise<{ id: string }> {
  exiger(peutEcrire(profil, cibleDroits(donnees.cible)));
  const { modeleId, ...saisie } = donnees;
  let modele = null;
  if (modeleId) {
    exiger(peutUtiliserModeles(profil));
    modele = await db.modeleMessage.findUnique({ where: { id: modeleId } });
    if (!modele) throw new ErreurMetier(MESSAGES_CAMPAGNE.MODELE_INTROUVABLE, "modeleId");
  }
  const canal = saisie.canal ?? modele?.canal;
  const categorie = saisie.categorie ?? modele?.categorie;
  const corps = saisie.corps ?? modele?.corps;
  for (const [champ, valeur] of Object.entries({ canal, categorie, corps })) {
    if (!valeur) throw new ErreurMetier(MESSAGES_CAMPAGNE.CHAMP_OBLIGATOIRE, champ);
  }
  const data = colonnes({
    nom: saisie.nom,
    cible: saisie.cible,
    canal: canal!,
    categorie: categorie!,
    corps: corps!,
    objet: saisie.objet ?? modele?.objet,
    modeWhatsApp: saisie.modeWhatsApp,
    modeleMetaNom: saisie.modeleMetaNom ?? modele?.modeleMetaNom,
    modeleMetaLangue: saisie.modeleMetaLangue ?? modele?.modeleMetaLangue,
  });
  return db.$transaction(async (tx) => {
    const { id } = await tx.campagne.create({
      data: { ...data, auteurId: profil.id },
      select: { id: true },
    });
    await journaliser({ acteur: profil.id, action: "CAMPAGNE_CREEE", cible: id }, tx);
    return { id };
  });
}

export function modifierBrouillon(
  { campagneId, ...donnees }: ModificationCampagne,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const campagne = exigerVisible(
      await tx.campagne.findUnique({ where: { id: campagneId } }),
      (c) => peutVoirCampagne(profil, c),
      MESSAGES_CAMPAGNE.INTROUVABLE,
    );
    exiger(peutGererCampagne(profil, campagne));
    exiger(peutEcrire(profil, cibleDroits(donnees.cible)));
    // Un message pratique part sans accord et malgré un désabonnement.
    if (campagne.categorie === "INFORMATION" && donnees.categorie === "PRATIQUE") {
      throw new ErreurMetier(MESSAGES_CAMPAGNE.INFORMATION_VERS_PRATIQUE, "categorie");
    }
    const { count } = await tx.campagne.updateMany({
      where: { id: campagneId, statut: "BROUILLON" },
      data: colonnes(donnees),
    });
    if (count === 0) throw new ErreurMetier(MESSAGES_CAMPAGNE.PAS_BROUILLON);
    await journaliser(
      { acteur: profil.id, action: "CAMPAGNE_MODIFIEE", cible: campagneId },
      tx,
    );
    return { id: campagneId };
  });
}
