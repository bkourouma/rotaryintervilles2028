// WhatsApp par lien : un lien par ligne, produit à la demande, jamais enregistré ni
// journalisé, puis « marqué comme envoyé » par le membre.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger, exigerVisible } from "@/server/projet/droits";

import { NUMERO_INJOIGNABLE, type MotifEcart } from "../constantes";
import { peutVoirDestinataires, type Profil } from "../droits";
import { terminerCampagnes } from "../file";
import { lienWhatsApp } from "../whatsapp/lien";
import { campagneGeree } from "./lancement";
import { MESSAGES_CAMPAGNE } from "./messages";
import { paiementPlusAttendu } from "./paiement";
import { refusAvantEnvoi } from "./refus";
import { preparerMessage } from "./rendu";

async function ligneGeree(destinataireId: string, profil: Profil) {
  const ligne = exigerVisible(
    await db.destinataireCampagne.findUnique({
      where: { id: destinataireId },
      include: { campagne: true },
    }),
    (l) => peutVoirDestinataires(profil, l.campagne),
    MESSAGES_CAMPAGNE.DESTINATAIRE_INTROUVABLE,
  );
  await campagneGeree(ligne.campagneId, profil);
  if (ligne.campagne.modeWhatsApp !== "LIEN") {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.PAS_PAR_LIEN);
  }
  return ligne;
}

async function ecarter(
  { id, campagneId }: { id: string; campagneId: string },
  motifEcart: MotifEcart,
): Promise<void> {
  await db.destinataireCampagne.updateMany({
    where: { id, statut: "A_ENVOYER" },
    data: { statut: "ECARTE", motifEcart },
  });
  await terminerCampagnes(campagneId);
}

export async function produireLien(
  destinataireId: string,
  profil: Profil,
): Promise<{ lien: string }> {
  const ligne = await ligneGeree(destinataireId, profil);
  const { campagne, telephone, statut } = ligne;
  if (campagne.statut !== "EN_COURS" || statut !== "A_ENVOYER" || !telephone) {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.NON_A_ENVOYER);
  }
  const refus = await refusAvantEnvoi(campagne, ligne);
  if (refus) {
    await ecarter(ligne, refus);
    throw new ErreurMetier(MESSAGES_CAMPAGNE[refus]);
  }
  if (await paiementPlusAttendu(campagne, ligne.variables)) {
    await ecarter(ligne, "DONNEE_MANQUANTE");
    throw new ErreurMetier(MESSAGES_CAMPAGNE.PAIEMENT_PLUS_ATTENDU);
  }
  const rendu = await preparerMessage(campagne, ligne);
  if (!rendu.ok) {
    // Un lien de désabonnement absent vient de la configuration, pas de la fiche.
    if (rendu.manquantes.some((nom) => nom !== "lienDesabonnement")) {
      await ecarter(ligne, "DONNEE_MANQUANTE");
    }
    throw new ErreurMetier(MESSAGES_CAMPAGNE.ESSAI_DONNEE_MANQUANTE);
  }
  return { lien: lienWhatsApp(telephone, rendu.texte) };
}

/** Refus d'un marquage sur une ligne déjà close ; rien n'est réécrit. */
async function dejaClose(
  tx: Prisma.TransactionClient,
  id: string,
  profil: Profil,
  voulu: "MARQUE_ENVOYE" | "ECHEC",
): Promise<void> {
  const { statut, erreur, marqueParId } = await tx.destinataireCampagne.findUniqueOrThrow({
    where: { id },
    select: { statut: true, erreur: true, marqueParId: true },
  });
  const injoignable = statut === "ECHEC" && erreur === NUMERO_INJOIGNABLE;
  if (statut === "MARQUE_ENVOYE" && marqueParId !== profil.id) {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.DEJA_MARQUE_ENVOYE);
  }
  // Le même geste répété par le même membre reste sans effet.
  if (marqueParId === profil.id && (voulu === "ECHEC" ? injoignable : statut === voulu)) return;
  if (injoignable) throw new ErreurMetier(MESSAGES_CAMPAGNE.DEJA_INJOIGNABLE);
  throw new ErreurMetier(MESSAGES_CAMPAGNE.NON_A_ENVOYER);
}

/** Clôt une ligne « à envoyer » ; la campagne se termine avec la dernière. */
async function clore(
  { id, campagneId }: { id: string; campagneId: string },
  profil: Profil,
  data: Prisma.DestinataireCampagneUpdateManyMutationInput,
  voulu: "MARQUE_ENVOYE" | "ECHEC",
  action: string,
): Promise<object> {
  await db.$transaction(async (tx) => {
    const { count } = await tx.destinataireCampagne.updateMany({
      where: { id, statut: "A_ENVOYER", campagne: { statut: "EN_COURS" } },
      data: { ...data, statut: voulu, marqueParId: profil.id },
    });
    if (count === 0) return dejaClose(tx, id, profil, voulu);
    await journaliser(
      { acteur: profil.id, action, cible: campagneId, details: "1 message" },
      tx,
    );
    await terminerCampagnes(campagneId, tx);
  });
  return {};
}

/** Idempotent pour son auteur ; un autre membre est prévenu. */
export async function marquerEnvoye(destinataireId: string, profil: Profil): Promise<object> {
  const ligne = await ligneGeree(destinataireId, profil);
  return clore(
    ligne,
    profil,
    { envoyeLe: new Date() },
    "MARQUE_ENVOYE",
    "CAMPAGNE_MESSAGE_MARQUE_ENVOYE",
  );
}

/** Administrateur, habilité ou auteur de la campagne, parmi ceux qui peuvent la gérer. */
export async function signalerInjoignable(
  destinataireId: string,
  profil: Profil,
): Promise<object> {
  const ligne = await ligneGeree(destinataireId, profil);
  exiger(
    profil.role === "ADMINISTRATEUR" ||
      profil.communication === true ||
      ligne.campagne.auteurId === profil.id,
  );
  return clore(
    ligne,
    profil,
    { erreur: NUMERO_INJOIGNABLE },
    "ECHEC",
    "CAMPAGNE_NUMERO_INJOIGNABLE",
  );
}
