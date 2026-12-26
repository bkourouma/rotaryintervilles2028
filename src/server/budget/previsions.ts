// Recettes prévues : saisie et import CSV. Une ligne par cible et par libellé.
//
// La liste est lue par tout le comité : une prévision de sponsoring ne porte donc jamais de
// libellé saisi (il pourrait nommer une entreprise). Il n'y en a qu'une.
import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { lireCsv, type Enregistrement } from "@/server/projet/budget/csv";
import { exiger } from "@/server/projet/droits";
import { montantPrevuFcfaSchema, titreSchema } from "@/server/projet/validation/commun";
import type { Erreurs } from "@/server/types";
import {
  CODES_FORMULE,
  LIBELLES_CODE_FORMULE,
  type CodeFormule,
} from "@/server/validation/constantes";

import {
  LIBELLES_TYPE_RECETTE_PREVUE,
  TYPES_RECETTE_PREVUE,
  type TypeRecettePrevue,
} from "./constantes";
import { peutGererPrevisions, peutVoirRapports, type ProfilSponsoring } from "./droits";
import { CATEGORIE_INDISPONIBLE, relireProfil } from "./recettes";
import {
  MAX_LIGNES_IMPORT_PREVISIONS,
  type creationPrevisionSchema,
  type modificationPrevisionSchema,
} from "./validation";

export const PREVISION_INTROUVABLE = "Prévision introuvable.";
export const PREVISION_EN_DOUBLE = "Cette recette est déjà prévue sous ce libellé.";

export interface VuePrevision {
  id: string;
  type: TypeRecettePrevue;
  formule: CodeFormule | null;
  categorieId: string | null;
  libelle: string;
  montantPrevuFcfa: number;
}

export async function lister(
  profil: ProfilSponsoring,
): Promise<{ previsions: VuePrevision[]; totalFcfa: number; droits: { gerer: boolean } }> {
  exiger(peutVoirRapports(profil));
  const previsions = await db.previsionRecette.findMany({
    select: {
      id: true,
      type: true,
      formule: true,
      categorieId: true,
      libelle: true,
      montantPrevuFcfa: true,
    },
  });
  previsions.sort(
    (a, b) =>
      TYPES_RECETTE_PREVUE.indexOf(a.type) - TYPES_RECETTE_PREVUE.indexOf(b.type) ||
      a.libelle.localeCompare(b.libelle, "fr"),
  );
  return {
    previsions,
    totalFcfa: previsions.reduce((s, p) => s + p.montantPrevuFcfa, 0),
    droits: { gerer: peutGererPrevisions(profil) },
  };
}

interface Cible {
  type: TypeRecettePrevue;
  formule: CodeFormule | null;
  categorieId: string | null;
}

/** Libellé enregistré et clé anti-doublon d'une prévision. */
function identite(cible: Cible, saisi: string | undefined, nomCible: string) {
  const libelle =
    cible.type === "SPONSORING" ? LIBELLES_TYPE_RECETTE_PREVUE.SPONSORING : (saisi ?? nomCible);
  const cle = `${cible.type}:${cible.formule ?? cible.categorieId ?? ""}:${normaliser(libelle)}`;
  return { libelle, cle };
}

export async function creer(
  profil: ProfilSponsoring,
  donnees: z.output<typeof creationPrevisionSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutGererPrevisions(acteur));
    const { type, montantPrevuFcfa } = donnees;
    const cible: Cible = {
      type,
      formule: donnees.formule ?? null,
      categorieId: donnees.categorieId ?? null,
    };
    let nom: string = LIBELLES_TYPE_RECETTE_PREVUE[type];
    if (cible.formule) nom = LIBELLES_CODE_FORMULE[cible.formule];
    if (cible.categorieId) {
      const categorie = await tx.categorieRecette.findUnique({
        where: { id: cible.categorieId },
      });
      if (!categorie?.active) throw new ErreurMetier(CATEGORIE_INDISPONIBLE, "categorieId");
      nom = categorie.libelle;
    }
    const { libelle, cle } = identite(cible, donnees.libelle, nom);
    if (await tx.previsionRecette.findUnique({ where: { cle } })) {
      throw new ErreurMetier(PREVISION_EN_DOUBLE, "libelle");
    }
    const { id } = await tx.previsionRecette.create({
      data: { ...cible, libelle, cle, montantPrevuFcfa },
      select: { id: true },
    });
    await journaliser({ acteur: acteur.id, action: "CREATION_PREVISION", cible: id }, tx);
    return { id };
  });
}

async function relire(tx: Prisma.TransactionClient, id: string) {
  const prevision = await tx.previsionRecette.findUnique({ where: { id } });
  if (!prevision) throw new ErreurMetier(PREVISION_INTROUVABLE, "previsionId");
  return prevision;
}

export async function modifier(
  profil: ProfilSponsoring,
  { previsionId, libelle, montantPrevuFcfa }: z.output<typeof modificationPrevisionSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutGererPrevisions(acteur));
    const prevision = await relire(tx, previsionId);
    const nouvelle = identite(prevision, libelle ?? prevision.libelle, prevision.libelle);
    const homonyme = await tx.previsionRecette.findUnique({ where: { cle: nouvelle.cle } });
    if (homonyme && homonyme.id !== previsionId) {
      throw new ErreurMetier(PREVISION_EN_DOUBLE, "libelle");
    }
    await tx.previsionRecette.update({
      where: { id: previsionId },
      data: { ...nouvelle, montantPrevuFcfa },
    });
    await journaliser(
      { acteur: acteur.id, action: "MODIFICATION_PREVISION", cible: previsionId },
      tx,
    );
    return { id: previsionId };
  });
}

export async function supprimer(
  profil: ProfilSponsoring,
  previsionId: string,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutGererPrevisions(acteur));
    await relire(tx, previsionId);
    await tx.previsionRecette.delete({ where: { id: previsionId } });
    await journaliser(
      { acteur: acteur.id, action: "SUPPRESSION_PREVISION", cible: previsionId },
      tx,
    );
    return { id: previsionId };
  });
}

// --- Import : « type ; cible ; libellé ; montant prévu » ---
// Cible : la formule (inscriptions) ou la catégorie (autres), vide sinon. Libellé
// facultatif. Tout ou rien ; une ligne déjà enregistrée n'est jamais modifiée.

export interface BilanImportPrevisions {
  creees: number;
  /** Lignes déjà enregistrées avec le même montant. */
  ignorees: number;
}

type ResultatImport = { bilan: BilanImportPrevisions } | { erreurs: Erreurs };

type Categorie = { id: string; libelle: string; active: boolean };

type Lue = Cible & { libelle: string; cle: string; montantPrevuFcfa: number };

function analyser(
  { cellules, inacheve }: Enregistrement,
  categories: Categorie[],
): Lue | string[] {
  if (inacheve) return ["Un guillemet ouvert n’est pas refermé."];
  if (cellules.length < 4 || cellules.slice(4).some((c) => c !== "")) {
    return ["La ligne doit avoir quatre colonnes\u00A0: type\u00A0; cible\u00A0; libellé\u00A0; montant prévu."];
  }
  if (cellules.some((c) => c.includes("\uFFFD"))) {
    return ["Caractères illisibles\u00A0: enregistrez le fichier au format CSV UTF-8."];
  }
  const [saisieType, saisieCible, saisieLibelle, saisieMontant] = cellules;
  const erreurs: string[] = [];
  const egal = (a: string, b: string) => normaliser(a) === normaliser(b);
  const type = TYPES_RECETTE_PREVUE.find(
    (t) => egal(t, saisieType) || egal(LIBELLES_TYPE_RECETTE_PREVUE[t], saisieType),
  );
  const cible: Cible = { type: type ?? "AUTRE", formule: null, categorieId: null };
  let nom: string = type ? LIBELLES_TYPE_RECETTE_PREVUE[type] : "";
  if (!type) erreurs.push(`Type inconnu\u00A0: «\u00A0${saisieType.slice(0, 60)}\u00A0».`);
  else if (type === "INSCRIPTION") {
    const formule = CODES_FORMULE.find(
      (f) => egal(f, saisieCible) || egal(LIBELLES_CODE_FORMULE[f], saisieCible),
    );
    if (!formule) erreurs.push(`Formule inconnue\u00A0: «\u00A0${saisieCible.slice(0, 60)}\u00A0».`);
    else {
      cible.formule = formule;
      nom = LIBELLES_CODE_FORMULE[formule];
    }
  } else if (type === "AUTRE") {
    const categorie = categories.find(
      (c) => c.active && (c.id === saisieCible || egal(c.libelle, saisieCible)),
    );
    if (!categorie) erreurs.push(`Catégorie inconnue\u00A0: «\u00A0${saisieCible.slice(0, 60)}\u00A0».`);
    else {
      cible.categorieId = categorie.id;
      nom = categorie.libelle;
    }
  } else if (saisieCible !== "") {
    erreurs.push("La colonne «\u00A0cible\u00A0» doit être vide pour ce type.");
  }
  const libelle = saisieLibelle === "" ? undefined : titreSchema.safeParse(saisieLibelle);
  if (libelle && !libelle.success) erreurs.push(`Libellé\u00A0: ${libelle.error.issues[0].message}`);
  const montant = montantPrevuFcfaSchema.safeParse(saisieMontant);
  if (!montant.success) erreurs.push(`Montant prévu\u00A0: ${montant.error.issues[0].message}`);
  if (erreurs.length > 0 || !montant.success) return erreurs;
  return {
    ...cible,
    ...identite(cible, libelle?.data, nom),
    montantPrevuFcfa: montant.data,
  };
}

export async function importer(
  profil: ProfilSponsoring,
  contenu: string,
): Promise<ResultatImport> {
  exiger(peutGererPrevisions(profil));
  const enregistrements = lireCsv(contenu);
  if (enregistrements.length > 0 && normaliser(enregistrements[0].cellules[0]) === "type") {
    enregistrements.shift();
  }
  if (enregistrements.length === 0) {
    return { erreurs: { contenu: ["Le fichier ne contient aucune prévision."] } };
  }
  if (enregistrements.length > MAX_LIGNES_IMPORT_PREVISIONS) {
    return {
      erreurs: { contenu: [`Le fichier dépasse ${MAX_LIGNES_IMPORT_PREVISIONS} prévisions.`] },
    };
  }

  return db.$transaction(async (tx): Promise<ResultatImport> => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutGererPrevisions(acteur));
    const categories = await tx.categorieRecette.findMany();
    const existantes = new Map(
      (await tx.previsionRecette.findMany({ select: { cle: true, montantPrevuFcfa: true } })).map(
        (p) => [p.cle, p.montantPrevuFcfa],
      ),
    );
    const erreurs: Erreurs = {};
    const vues = new Map<string, number>();
    const aCreer: Lue[] = [];
    let ignorees = 0;

    for (const enregistrement of enregistrements) {
      const champ = `ligne.${enregistrement.ligne}`;
      const lue = analyser(enregistrement, categories);
      if (Array.isArray(lue)) {
        erreurs[champ] = lue;
        continue;
      }
      const premiere = vues.get(lue.cle);
      if (premiere !== undefined) {
        erreurs[champ] = [`Même recette qu’à la ligne ${premiere}.`];
        continue;
      }
      vues.set(lue.cle, enregistrement.ligne);
      const montant = existantes.get(lue.cle);
      if (montant === undefined) aCreer.push(lue);
      else if (montant === lue.montantPrevuFcfa) ignorees += 1;
      else {
        erreurs[champ] = [
          "Cette recette est déjà prévue avec un autre montant\u00A0: modifiez-la dans l’application.",
        ];
      }
    }
    if (Object.keys(erreurs).length > 0) return { erreurs };

    if (aCreer.length > 0) await tx.previsionRecette.createMany({ data: aCreer });
    await journaliser(
      {
        acteur: acteur.id,
        action: "IMPORT_PREVISIONS",
        cible: "budget",
        details: `${aCreer.length} ligne(s) créée(s)\u00A0; ${ignorees} ignorée(s)`,
      },
      tx,
    );
    return { bilan: { creees: aCreer.length, ignorees } };
  });
}
