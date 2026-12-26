// Import CSV (point-virgule) d'entreprises, avec un contact facultatif par ligne.
// Tout ou rien sur les erreurs : à la moindre, rien n'est créé. Un doublon (nom déjà
// enregistré ou répété dans le fichier) est signalé et n'est ni recréé ni modifié.
import { normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { journaliser } from "@/server/journal";
import { lireCsv, type Enregistrement } from "@/server/projet/budget/csv";
import { exiger } from "@/server/projet/droits";
import type { Erreurs } from "@/server/types";
import { emailSchema, telephoneSchema } from "@/server/validation/commun";
import type { z } from "zod";

import {
  cleEntreprise,
  LIBELLES_ORIGINE_ENTREPRISE,
  ORIGINES_ENTREPRISE,
  type OrigineEntreprise,
} from "../constantes";
import { peutImporterSponsors, type ProfilSponsoring } from "../droits";
import {
  adresseSchema,
  fonctionContactSchema,
  nomContactSchema,
  nomPublicSchema,
  notesSchema,
  prenomsContactSchema,
  raisonSocialeSchema,
  secteurSchema,
  siteWebSchema,
} from "../validation/commun";
import { MAX_LIGNES_IMPORT } from "../validation/entreprises";

/** Colonnes attendues, dans cet ordre. Seule la première est obligatoire. */
export const COLONNES_IMPORT = [
  "Raison sociale",
  "Nom public",
  "Secteur",
  "Site web",
  "Adresse",
  "Origine",
  "Notes",
  "Contact : nom",
  "Contact : prénoms",
  "Contact : fonction",
  "Contact : e-mail",
  "Contact : téléphone",
] as const;

export interface Doublon {
  ligne: number;
  raisonSociale: string;
  motif: string;
}

export interface BilanImportEntreprises {
  creees: number;
  contactsCrees: number;
  doublons: Doublon[];
}

/** Clés `ligne.<numéro dans le fichier>`, ou `contenu` pour le fichier entier. */
export type ResultatImport = { bilan: BilanImportEntreprises } | { erreurs: Erreurs };

function trouverOrigine(saisie: string): OrigineEntreprise | undefined {
  if (saisie === "") return "DEMARCHAGE";
  const cherche = normaliser(saisie);
  return ORIGINES_ENTREPRISE.find(
    (o) => normaliser(o) === cherche || normaliser(LIBELLES_ORIGINE_ENTREPRISE[o]) === cherche,
  );
}

function analyser({ cellules, inacheve }: Enregistrement) {
  if (inacheve) return ["Un guillemet ouvert n’est pas refermé."];
  // Excel ajoute volontiers des colonnes vides en fin de ligne.
  if (cellules.slice(COLONNES_IMPORT.length).some((c) => c !== "")) {
    return [`La ligne a plus de ${COLONNES_IMPORT.length} colonnes.`];
  }
  if (cellules.some((c) => c.includes("\uFFFD"))) {
    return ["Caractères illisibles\u00A0: enregistrez le fichier au format CSV UTF-8."];
  }
  const erreurs: string[] = [];
  const lire = <S extends z.ZodType>(colonne: number, schema: S): z.output<S> | null => {
    const saisie = cellules[colonne] ?? "";
    if (saisie === "" && colonne !== 0) return null;
    const lu = schema.safeParse(saisie);
    if (lu.success) return lu.data;
    erreurs.push(`${COLONNES_IMPORT[colonne]}\u00A0: ${lu.error.issues[0].message}`);
    return null;
  };

  const origine = trouverOrigine(cellules[5] ?? "");
  if (!origine) erreurs.push("Origine inconnue.");
  const entreprise = {
    raisonSociale: lire(0, raisonSocialeSchema),
    nomPublic: lire(1, nomPublicSchema),
    secteur: lire(2, secteurSchema),
    siteWeb: lire(3, siteWebSchema),
    adresse: lire(4, adresseSchema),
    notes: lire(6, notesSchema),
  };
  const contact = {
    nom: lire(7, nomContactSchema),
    prenoms: lire(8, prenomsContactSchema),
    fonction: lire(9, fonctionContactSchema),
    email: lire(10, emailSchema),
    telephone: lire(11, telephoneSchema),
  };
  const avecContact = cellules.slice(7, COLONNES_IMPORT.length).some((c) => c !== "");
  if (avecContact && (cellules[7] ?? "") === "") {
    erreurs.push("Contact\u00A0: indiquez son nom.");
  }
  const { raisonSociale } = entreprise;
  if (erreurs.length > 0 || !origine || raisonSociale === null) return erreurs;
  return {
    entreprise: { ...entreprise, raisonSociale, origine },
    contact: contact.nom === null ? null : { ...contact, nom: contact.nom },
  };
}

const estEntete = ({ cellules }: Enregistrement) =>
  normaliser(cellules[0]) === normaliser(COLONNES_IMPORT[0]);

export async function importer(
  contenu: string,
  profil: ProfilSponsoring,
): Promise<ResultatImport> {
  exiger(peutImporterSponsors(profil));
  const enregistrements = lireCsv(contenu);
  if (enregistrements.length > 0 && estEntete(enregistrements[0])) enregistrements.shift();
  if (enregistrements.length === 0) {
    return { erreurs: { contenu: ["Le fichier ne contient aucune entreprise."] } };
  }
  if (enregistrements.length > MAX_LIGNES_IMPORT) {
    return { erreurs: { contenu: [`Le fichier dépasse ${MAX_LIGNES_IMPORT} entreprises.`] } };
  }

  const erreurs: Erreurs = {};
  const lues = enregistrements.flatMap((enregistrement) => {
    const lue = analyser(enregistrement);
    if (!Array.isArray(lue)) return [{ ligne: enregistrement.ligne, ...lue }];
    erreurs[`ligne.${enregistrement.ligne}`] = lue;
    return [];
  });
  if (Object.keys(erreurs).length > 0) return { erreurs };

  return db.$transaction(async (tx): Promise<ResultatImport> => {
    const existantes = new Set(
      (await tx.entreprise.findMany({ select: { cle: true } })).map((e) => e.cle),
    );
    const premieres = new Map<string, number>();
    const doublons: Doublon[] = [];
    const aCreer = new Map<string, (typeof lues)[number]>();
    for (const lue of lues) {
      const { raisonSociale } = lue.entreprise;
      const cle = cleEntreprise(raisonSociale);
      const premiere = premieres.get(cle);
      if (existantes.has(cle)) {
        doublons.push({ ligne: lue.ligne, raisonSociale, motif: "Déjà enregistrée." });
      } else if (premiere !== undefined) {
        const motif = `Même nom qu’à la ligne ${premiere}.`;
        doublons.push({ ligne: lue.ligne, raisonSociale, motif });
      } else {
        premieres.set(cle, lue.ligne);
        aCreer.set(cle, lue);
      }
    }

    let contactsCrees = 0;
    if (aCreer.size > 0) {
      // Écritures groupées : la transaction reste courte.
      const creees = await tx.entreprise.createManyAndReturn({
        data: [...aCreer].map(([cle, { entreprise }]) => ({
          ...entreprise,
          cle,
          creeParId: profil.id,
        })),
        select: { id: true, cle: true },
      });
      await tx.changementEtape.createMany({
        data: creees.map(({ id }) => ({
          entrepriseId: id,
          auteurId: profil.id,
          apres: "IDENTIFIE" as const,
        })),
      });
      const contacts = creees.flatMap(({ id, cle }) => {
        const contact = aCreer.get(cle)?.contact;
        return contact ? [{ ...contact, entrepriseId: id, principal: true }] : [];
      });
      contactsCrees = contacts.length;
      if (contactsCrees > 0) await tx.contactSponsor.createMany({ data: contacts });
    }
    await journaliser(
      {
        acteur: profil.id,
        action: "ENTREPRISES_IMPORTEES",
        cible: "sponsors",
        details: `${aCreer.size} entreprise(s) créée(s)\u00A0; ${doublons.length} doublon(s)`,
      },
      tx,
    );
    return { bilan: { creees: aCreer.size, contactsCrees, doublons } };
  });
}
