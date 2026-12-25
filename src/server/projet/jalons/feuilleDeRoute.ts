// Reprise des étapes de la feuille de route publique en jalons transversaux.
//
// La clé `origine` vient du TITRE de l'étape : une date qui change ne recrée pas le
// jalon, et un jalon déjà présent n'est jamais réécrit. Renommer une étape dans
// `src/content/feuilleDeRoute.ts` crée en revanche un nouveau jalon.
import { feuilleDeRoute } from "@/content/feuilleDeRoute";
import { normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { journaliser } from "@/server/journal";

import { estJour, type EcheanceJalon } from "../dates";

const NOMS_MOIS = [
  "janvier",
  "fevrier",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "aout",
  "septembre",
  "octobre",
  "novembre",
  "decembre",
];

/**
 * « 28 janvier 2027 » : JOUR ; « février 2028 » : MOIS, aucun quantième inventé ; tout
 * le reste (« J+15 ») : SANS_DATE avec le texte d'origine.
 */
export function lirePeriode(periode: string): EcheanceJalon {
  const simple = periode.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const trouve = /^(?:(\d{1,2})(?:er)?\s+)?([a-z]+)\s+(\d{4})$/.exec(simple);
  const mois = trouve ? NOMS_MOIS.indexOf(trouve[2]) + 1 : 0;
  if (trouve && mois > 0) {
    const [, quantieme, , annee] = trouve;
    const moisIso = `${annee}-${String(mois).padStart(2, "0")}`;
    if (!quantieme) return { precision: "MOIS", echeance: moisIso, periode: null };
    const jour = `${moisIso}-${quantieme.padStart(2, "0")}`;
    if (estJour(jour)) return { precision: "JOUR", echeance: jour, periode: null };
  }
  return { precision: "SANS_DATE", echeance: null, periode };
}

export function jalonsFeuilleDeRoute() {
  return feuilleDeRoute.map(({ periode, titre }) => ({
    origine: `feuille-de-route:${normaliser(titre).replace(/[^a-z0-9]+/g, "-")}`,
    titre,
    ...lirePeriode(periode),
  }));
}

/**
 * Crée les jalons de la feuille de route qui manquent ; renvoie leur nombre. Peut être
 * appelée par toute lecture, HORS transaction : sans rien à créer, elle n'écrit rien.
 * `acteur` : compte à l'origine, sinon « systeme ».
 */
export async function assurerJalonsFeuilleDeRoute(acteur = "systeme"): Promise<number> {
  const attendus = jalonsFeuilleDeRoute();
  const where = { origine: { in: attendus.map(({ origine }) => origine) } };
  if ((await db.jalon.count({ where })) === attendus.length) return 0;

  // Relu dans la transaction : deux appels simultanés ne créent rien en double.
  return db.$transaction(async (tx) => {
    const presents = new Set(
      (await tx.jalon.findMany({ where, select: { origine: true } })).map((j) => j.origine),
    );
    const manquants = attendus.filter(({ origine }) => !presents.has(origine));
    if (manquants.length === 0) return 0;
    await tx.jalon.createMany({ data: manquants });
    await journaliser(
      {
        acteur,
        action: "JALONS_INITIALISES",
        cible: "feuille-de-route",
        details: `${manquants.length} jalon(s)`,
      },
      tx,
    );
    return manquants.length;
  });
}
