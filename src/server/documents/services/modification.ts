// Modification d'un document : fiche, rangement, statut, visibilité, version restaurée.
import type { z } from "zod";

import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { exiger } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";

import {
  LIBELLES_STATUT_DOCUMENT,
  LIBELLES_VISIBILITE_DOCUMENT,
  visibilitesPossibles,
} from "../constantes";
import {
  peutAjouterVersion,
  peutChangerStatutDocument,
  peutChangerVisibilite,
  peutDeplacerDocument,
  peutModifierDocument,
} from "../droits";
import type * as schemas from "../validation/documents";
import { consigner, exigerComptesActifs, exigerDocument, MESSAGES_DOCUMENT } from "./commun";
import { creerVersion } from "./depot";

type Entree<S extends z.ZodType> = z.output<S>;

export async function modifierDocument(
  { id, titre, description, etiquettes }: Entree<typeof schemas.modificationDocumentSchema>,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, id);
    exiger(peutModifierDocument(profil, document));
    const champs = [
      titre !== undefined && "titre",
      description !== undefined && "description",
      etiquettes !== undefined && "étiquettes",
    ].filter(Boolean);
    if (champs.length === 0) return { id };
    if (etiquettes) {
      await tx.etiquetteDocument.deleteMany({ where: { documentId: id } });
    }
    await tx.document.update({
      where: { id },
      data: {
        titre,
        description,
        updatedAt: new Date(),
        ...(etiquettes && { etiquettes: { create: etiquettes } }),
      },
    });
    await consigner(
      tx,
      { ...document, titre: titre ?? document.titre },
      "MODIFICATION",
      profil.id,
      `Champs : ${champs.join(", ")}`,
    );
    return { id };
  });
}

export async function deplacerDocument(
  {
    id,
    espace: commission,
    dossierId,
    visibilite,
  }: Entree<typeof schemas.deplacementDocumentSchema>,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, id);
    exiger(peutDeplacerDocument(profil, document, { commission }));
    const change = commission !== document.commission;
    const nouvelle = visibilite ?? document.visibilite;
    if (!change && nouvelle !== document.visibilite) {
      throw new ErreurMetier(MESSAGES_DOCUMENT.VISIBILITE_SANS_DEPLACEMENT, "visibilite");
    }
    if (!visibilitesPossibles(commission).includes(nouvelle)) {
      throw new ErreurMetier(MESSAGES_DOCUMENT.VISIBILITE_A_CHOISIR, "visibilite");
    }
    if (nouvelle !== document.visibilite) exiger(peutChangerVisibilite(profil, document));
    if (dossierId) {
      const dossier = await tx.dossierDocument.findUnique({
        where: { id: dossierId },
        select: { commission: true },
      });
      if (!dossier || dossier.commission !== commission) {
        throw new ErreurMetier(MESSAGES_DOCUMENT.DOSSIER_INTROUVABLE, "dossierId");
      }
    }
    const destination = dossierId ?? null;
    if (!change && destination === document.dossierId) return { id };

    await tx.document.update({
      where: { id },
      data: { commission, dossierId: destination, visibilite: nouvelle },
    });
    // Hors « Personnes désignées », les noms ne servent plus : ils ne doivent pas revenir.
    if (nouvelle !== "RESTREINT") await tx.accesDocument.deleteMany({ where: { documentId: id } });
    const deplace = { ...document, commission };
    await consigner(
      tx,
      deplace,
      "DEPLACEMENT",
      profil.id,
      `Espace ${document.commission ?? "commun"} → ${commission ?? "commun"}\u00A0; dossier ${destination ?? "racine"}`,
    );
    if (nouvelle !== document.visibilite) {
      await consigner(tx, deplace, "VISIBILITE", profil.id, `${document.visibilite} → ${nouvelle}`);
    }
    return { id };
  });
}

export async function changerStatutDocument(
  { id, statut }: Entree<typeof schemas.changementStatutSchema>,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, id);
    exiger(peutChangerStatutDocument(profil, document));
    if (statut === document.statut) return { id };
    await tx.document.update({ where: { id }, data: { statut } });
    await consigner(
      tx,
      document,
      "STATUT",
      profil.id,
      `${LIBELLES_STATUT_DOCUMENT[document.statut]} → ${LIBELLES_STATUT_DOCUMENT[statut]}`,
    );
    return { id };
  });
}

export async function changerVisibiliteDocument(
  { id, visibilite, acces }: Entree<typeof schemas.changementVisibiliteSchema>,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, id);
    if (!visibilitesPossibles(document.commission).includes(visibilite)) {
      throw new ErreurMetier(MESSAGES_DOCUMENT.VISIBILITE_IMPOSSIBLE, "visibilite");
    }
    exiger(peutChangerVisibilite(profil, document, visibilite));
    if (visibilite !== "RESTREINT" && acces && acces.length > 0) {
      throw new ErreurMetier(MESSAGES_DOCUMENT.ACCES_HORS_RESTREINT, "acces");
    }

    const avant = document.acces.map(({ compteId }) => compteId);
    const apres = visibilite === "RESTREINT" ? (acces ?? avant) : [];
    const ajoutes = apres.filter((compteId) => !avant.includes(compteId));
    const retires = avant.filter((compteId) => !apres.includes(compteId));
    if (visibilite === document.visibilite && !ajoutes.length && !retires.length) return { id };

    // Un compte désactivé déjà nommé peut rester ; seuls les ajouts sont contrôlés.
    await exigerComptesActifs(tx, ajoutes);
    await tx.accesDocument.deleteMany({
      where: { documentId: id, compteId: { in: retires } },
    });
    await tx.document.update({
      where: { id },
      data: {
        visibilite,
        updatedAt: new Date(),
        acces: { create: ajoutes.map((compteId) => ({ compteId })) },
      },
    });
    const details = [
      `${LIBELLES_VISIBILITE_DOCUMENT[document.visibilite]} → ${LIBELLES_VISIBILITE_DOCUMENT[visibilite]}`,
      ajoutes.length && `ajoutés : ${ajoutes.join(", ")}`,
      retires.length && `retirés : ${retires.join(", ")}`,
    ].filter(Boolean);
    await consigner(tx, document, "VISIBILITE", profil.id, details.join(" ; "));
    return { id };
  });
}

/** Reprend le fichier d'une ancienne version dans une nouvelle : rien n'est copié. */
export async function restaurerVersion(
  { documentId, numero, note }: Entree<typeof schemas.restaurationVersionSchema>,
  profil: Profil,
): Promise<{ id: string; numero: number }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, documentId);
    exiger(peutAjouterVersion(profil, document));
    const versions = await tx.versionDocument.findMany({
      where: { documentId },
      orderBy: { numero: "desc" },
      select: { numero: true, fichierId: true },
    });
    const reprise = versions.find((version) => version.numero === numero);
    if (!reprise) throw new ErreurMetier(MESSAGES_DOCUMENT.VERSION_INTROUVABLE, "numero");
    if (reprise.numero === versions[0].numero) {
      throw new ErreurMetier(MESSAGES_DOCUMENT.VERSION_COURANTE, "numero");
    }
    const nouveau = await creerVersion(tx, {
      documentId,
      fichierId: reprise.fichierId,
      note,
      restaureeDe: numero,
      auteurId: profil.id,
    });
    await consigner(
      tx,
      document,
      "RESTAURATION_VERSION",
      profil.id,
      `Version ${numero} reprise en version ${nouveau}`,
    );
    return { id: documentId, numero: nouveau };
  });
}
