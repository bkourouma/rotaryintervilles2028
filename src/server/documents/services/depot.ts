// Dépôt d'un document et nouvelles versions. Les droits sont vérifiés AVANT d'écrire le
// fichier, puis de nouveau dans la transaction qui l'enregistre.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { exiger } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";
import { avecFichier, TAILLE_MAX_DOCUMENT } from "@/server/projet/stockage";

import { visibiliteParDefaut, visibilitesPossibles } from "../constantes";
import { peutAjouterVersion, peutDeposer, peutDeposerAvecVisibilite } from "../droits";
import type { DepotDocument } from "../validation/documents";
import {
  consigner,
  exigerComptesActifs,
  exigerDocument,
  MESSAGES_DOCUMENT,
  relireProfil,
  type Tx,
} from "./commun";

export interface FichierEnvoye {
  nom: string;
  contenu: Uint8Array;
}

async function verifierDepot(
  client: Pick<Tx, "dossierDocument" | "compteComite">,
  profil: Profil,
  donnees: DepotDocument,
) {
  const { espace: commission, dossierId, acces } = donnees;
  exiger(peutDeposer(profil, { commission }));
  const visibilite = donnees.visibilite ?? visibiliteParDefaut(commission);
  if (!visibilitesPossibles(commission).includes(visibilite)) {
    throw new ErreurMetier(MESSAGES_DOCUMENT.VISIBILITE_IMPOSSIBLE, "visibilite");
  }
  exiger(peutDeposerAvecVisibilite(profil, { commission }, visibilite));
  if (acces.length > 0 && visibilite !== "RESTREINT") {
    throw new ErreurMetier(MESSAGES_DOCUMENT.ACCES_HORS_RESTREINT, "acces");
  }
  await exigerComptesActifs(client, acces);
  if (dossierId) {
    const dossier = await client.dossierDocument.findUnique({
      where: { id: dossierId },
      select: { commission: true },
    });
    if (!dossier || dossier.commission !== commission) {
      throw new ErreurMetier(MESSAGES_DOCUMENT.DOSSIER_INTROUVABLE, "dossierId");
    }
  }
  return { commission, visibilite };
}

/** Nouveau document, en brouillon, avec sa version 1. */
export async function deposerDocument(
  profil: Profil,
  donnees: DepotDocument,
  envoi: FichierEnvoye,
): Promise<{ id: string; numero: number }> {
  await verifierDepot(db, profil, donnees);
  return avecFichier({ ...envoi, tailleMax: TAILLE_MAX_DOCUMENT }, (fichier) =>
    db.$transaction(async (tx) => {
      const actuel = await relireProfil(tx, profil.id);
      const { commission, visibilite } = await verifierDepot(tx, actuel, donnees);
      const { titre, description, dossierId, etiquettes, acces, note } = donnees;
      const { id: fichierId } = await tx.fichierDocument.create({ data: fichier });
      const document = await tx.document.create({
        data: {
          titre,
          description,
          commission,
          dossierId,
          visibilite,
          auteurId: actuel.id,
          etiquettes: { create: etiquettes },
          acces: { create: acces.map((compteId) => ({ compteId })) },
          versions: { create: { numero: 1, fichierId, note, auteurId: actuel.id } },
        },
        select: { id: true, titre: true, commission: true },
      });
      await consigner(tx, document, "DEPOT", actuel.id, `Version 1\u00A0; visibilité ${visibilite}`);
      return { id: document.id, numero: 1 };
    }),
  );
}

/** Refuse avant de lire le corps de la requête : 404 si invisible, 403 si non modifiable. */
export async function verifierNouvelleVersion(profil: Profil, documentId: string) {
  const document = await exigerDocument(db, profil, documentId);
  exiger(peutAjouterVersion(profil, document));
}

/** Ajoute une version à la suite et la rend courante. */
export async function creerVersion(
  tx: Tx,
  donnees: {
    documentId: string;
    fichierId: string;
    auteurId: string;
    note?: string;
    restaureeDe?: number;
  },
): Promise<number> {
  const { _max } = await tx.versionDocument.aggregate({
    where: { documentId: donnees.documentId },
    _max: { numero: true },
  });
  const numero = (_max.numero ?? 0) + 1;
  await tx.versionDocument.create({ data: { ...donnees, numero } });
  await tx.document.update({
    where: { id: donnees.documentId },
    data: { updatedAt: new Date() },
  });
  return numero;
}

export async function ajouterVersion(
  profil: Profil,
  documentId: string,
  envoi: FichierEnvoye,
  note: string | undefined,
): Promise<{ id: string; numero: number }> {
  await verifierNouvelleVersion(profil, documentId);
  return avecFichier({ ...envoi, tailleMax: TAILLE_MAX_DOCUMENT }, (fichier) =>
    db.$transaction(async (tx) => {
      const actuel = await relireProfil(tx, profil.id);
      const document = await exigerDocument(tx, actuel, documentId);
      exiger(peutAjouterVersion(actuel, document));
      const { id: fichierId } = await tx.fichierDocument.create({ data: fichier });
      const numero = await creerVersion(tx, {
        documentId,
        fichierId,
        note,
        auteurId: actuel.id,
      });
      await consigner(tx, document, "NOUVELLE_VERSION", actuel.id, `Version ${numero}`);
      return { id: documentId, numero };
    }),
  );
}
