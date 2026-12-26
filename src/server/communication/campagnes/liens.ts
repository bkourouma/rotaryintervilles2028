// WhatsApp par lien : un lien par ligne, produit à la demande, jamais enregistré ni
// journalisé, puis « marqué comme envoyé » par le membre.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exigerVisible } from "@/server/projet/droits";

import type { MotifEcart } from "../constantes";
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
  if (!rendu.ok) throw new ErreurMetier(MESSAGES_CAMPAGNE.ESSAI_DONNEE_MANQUANTE);
  return { lien: lienWhatsApp(telephone, rendu.texte) };
}

/** Idempotent : la première date et le premier auteur sont conservés. */
export async function marquerEnvoye(destinataireId: string, profil: Profil): Promise<object> {
  const { campagneId } = await ligneGeree(destinataireId, profil);
  await db.$transaction(async (tx) => {
    const { count } = await tx.destinataireCampagne.updateMany({
      where: { id: destinataireId, statut: "A_ENVOYER", campagne: { statut: "EN_COURS" } },
      data: { statut: "MARQUE_ENVOYE", marqueParId: profil.id, envoyeLe: new Date() },
    });
    if (count === 0) {
      const { statut } = await tx.destinataireCampagne.findUniqueOrThrow({
        where: { id: destinataireId },
        select: { statut: true },
      });
      if (statut !== "MARQUE_ENVOYE") throw new ErreurMetier(MESSAGES_CAMPAGNE.NON_A_ENVOYER);
      return;
    }
    await journaliser(
      {
        acteur: profil.id,
        action: "CAMPAGNE_MESSAGE_MARQUE_ENVOYE",
        cible: campagneId,
        details: "1 message",
      },
      tx,
    );
    await terminerCampagnes(campagneId, tx);
  });
  return {};
}
