// Saisies et affichage des comptes rendus. Module pur.
import { estCommission, IDS_COMMISSION } from "@/server/projet/referentiel";
import { STATUTS_COMPTE_RENDU, type StatutCompteRendu } from "@/server/projet/constantes";
import type { Erreurs } from "@/server/types";

import { lireChoix, lirePage, type ParametresUrl } from "../../url";

/** Lignes d’action vides toujours proposées (sans JavaScript, on ne peut pas en ajouter). */
export const LIGNES_VIDES_CREATION = 3;
export const LIGNES_VIDES_MODIFICATION = 2;

export interface LigneAction {
  id: string;
  libelle: string;
  commission: string;
  responsable: string;
  echeance: string;
  retirer: boolean;
  convertie: boolean;
}

export interface ValeursCompteRendu {
  titre: string;
  date: string;
  commission: string;
  lieu: string;
  lienVisio: string;
  ordreDuJour: string;
  presentIds: string[];
  invites: string;
  decisions: string;
  actions: LigneAction[];
}

export const ligneVide = (): LigneAction => ({
  id: "",
  libelle: "",
  commission: "",
  responsable: "",
  echeance: "",
  retirer: false,
  convertie: false,
});

export const lignesVides = (nombre: number): LigneAction[] =>
  Array.from({ length: nombre }, ligneVide);

/** Champs rendus au formulaire après un refus. */
export const CHAMPS_CONSERVES = [
  "titre",
  "date",
  "commission",
  "lieu",
  "lienVisio",
  "ordreDuJour",
  "presentIds",
  "invites",
  "decisions",
  "actionId",
  "actionLibelle",
  "actionCommission",
  "actionResponsable",
  "actionEcheance",
  "actionRetirer",
] as const;

/** Une saisie « une par ligne » : lignes non vides, sans espaces de bordure. */
export function lignes(texte: string): string[] {
  return texte
    .split(/\r?\n/)
    .map((ligne) => ligne.trim())
    .filter(Boolean);
}

const lire = (formulaire: FormData, nom: string): string => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

const tous = (formulaire: FormData, nom: string): string[] =>
  formulaire.getAll(nom).map((v) => (typeof v === "string" ? v : ""));

/**
 * Entrée du moteur, et `rangs` : pour chaque action envoyée, sa ligne dans le formulaire.
 * Les lignes nouvelles restées vides et les actions cochées « Retirer » ne partent pas.
 */
export function lireSaisieCompteRendu(formulaire: FormData) {
  const ids = tous(formulaire, "actionId");
  const libelles = tous(formulaire, "actionLibelle");
  const commissions = tous(formulaire, "actionCommission");
  const responsables = tous(formulaire, "actionResponsable");
  const echeances = tous(formulaire, "actionEcheance");
  const retirees = new Set(tous(formulaire, "actionRetirer"));
  const rangs: number[] = [];
  const actions = libelles.flatMap((libelle, rang) => {
    const id = ids[rang] ?? "";
    const commission = commissions[rang] ?? "";
    const responsableId = responsables[rang] ?? "";
    const echeance = echeances[rang] ?? "";
    if (id && retirees.has(id)) return [];
    if (!id && ![libelle, commission, responsableId, echeance].some((v) => v.trim())) return [];
    rangs.push(rang);
    return [{ ...(id && { id }), libelle, commission, responsableId, echeance }];
  });
  return {
    rangs,
    entree: {
      titre: lire(formulaire, "titre"),
      date: lire(formulaire, "date"),
      commission: lire(formulaire, "commission"),
      lieu: lire(formulaire, "lieu"),
      lienVisio: lire(formulaire, "lienVisio"),
      ordreDuJour: lire(formulaire, "ordreDuJour"),
      presentIds: tous(formulaire, "presentIds"),
      invites: lignes(lire(formulaire, "invites")),
      decisions: lignes(lire(formulaire, "decisions")),
      actions,
    },
  };
}

/** Le moteur numérote les actions envoyées ; l’écran, les lignes. */
export function remettreRangs(erreurs: Erreurs, rangs: readonly number[]): Erreurs {
  return Object.fromEntries(
    Object.entries(erreurs).map(([cle, messages]) => [
      cle.replace(/^actions\.(\d+)/, (tout, n) =>
        rangs[Number(n)] === undefined ? tout : `actions.${rangs[Number(n)]}`,
      ),
      messages,
    ]),
  );
}

/** Messages d’une saisie « une par ligne » (`decisions`, `decisions.2`). */
export function erreurDeListe(erreurs: Erreurs | undefined, nom: string, libelle: string) {
  const messages = Object.entries(erreurs ?? {}).flatMap(([cle, textes]) => {
    if (cle === nom) return textes;
    const trouve = new RegExp(`^${nom}\\.(\\d+)$`).exec(cle);
    return trouve ? textes.map((t) => `${libelle} n° ${Number(trouve[1]) + 1} : ${t}`) : [];
  });
  return messages.length > 0 ? messages.join(" ") : undefined;
}

const CHAMPS_SIMPLES = [
  "titre",
  "date",
  "commission",
  "lieu",
  "lienVisio",
  "ordreDuJour",
  "presentIds",
  "invites",
  "decisions",
];

/** Vrai si le message s’affiche sous un champ du formulaire (sinon : bandeau). */
export function erreurAffichee(cle: string): boolean {
  return (
    CHAMPS_SIMPLES.includes(cle) ||
    /^(invites|decisions|presentIds)\.\d+$/.test(cle) ||
    /^actions\.\d+\.(libelle|commission|responsableId|echeance)$/.test(cle)
  );
}

/** Ce que le formulaire montre : les saisies refusées, sinon les valeurs de départ. */
export function valeursAffichees(
  initial: ValeursCompteRendu,
  listes: Record<string, string[]> | undefined,
): ValeursCompteRendu {
  if (!listes) return initial;
  const un = (nom: string) => listes[nom]?.[0] ?? "";
  const retirees = new Set(listes.actionRetirer);
  const converties = new Set(initial.actions.filter((a) => a.convertie).map((a) => a.id));
  return {
    titre: un("titre"),
    date: un("date"),
    commission: un("commission"),
    lieu: un("lieu"),
    lienVisio: un("lienVisio"),
    ordreDuJour: un("ordreDuJour"),
    presentIds: listes.presentIds ?? [],
    invites: un("invites"),
    decisions: un("decisions"),
    actions: (listes.actionLibelle ?? []).map((libelle, rang) => {
      const id = listes.actionId?.[rang] ?? "";
      return {
        id,
        libelle,
        commission: listes.actionCommission?.[rang] ?? "",
        responsable: listes.actionResponsable?.[rang] ?? "",
        echeance: listes.actionEcheance?.[rang] ?? "",
        retirer: retirees.has(id) && id !== "",
        convertie: converties.has(id),
      };
    }),
  };
}

/** Ajoute aux comptes proposés ceux déjà choisis qui n’y sont plus (compte désactivé). */
export function completerComptes(
  comptes: readonly { id: string; nom: string }[],
  choisis: readonly ({ id: string; nom: string } | null)[],
): { id: string; nom: string }[] {
  const parId = new Map(comptes.map((c) => [c.id, c]));
  for (const compte of choisis) if (compte && !parId.has(compte.id)) parId.set(compte.id, compte);
  return [...parId.values()];
}

export const PLENIERE = "pleniere";
const FILTRES_COMMISSION = [...IDS_COMMISSION, PLENIERE] as const;

export interface FiltresReunions {
  /** Identifiant de commission, `pleniere`, ou vide. */
  filtre: string;
  statut: StatutCompteRendu | "";
  page: number;
}

export function lireFiltresReunions(parametres: ParametresUrl): FiltresReunions {
  return {
    filtre: lireChoix(parametres, "filtre", FILTRES_COMMISSION) ?? "",
    statut: lireChoix(parametres, "statut", STATUTS_COMPTE_RENDU) ?? "",
    page: lirePage(parametres),
  };
}

export function entreeListe({ filtre, statut, page }: FiltresReunions) {
  return {
    page,
    ...(statut && { statut }),
    ...(filtre === PLENIERE && { pleniere: true }),
    ...(estCommission(filtre) && { commission: filtre }),
  };
}

/** Qui la publication prévient (même règle que `validerCompteRendu`). */
export function texteDestinataires(commission: string | null): string {
  return commission
    ? "Les personnes présentes qui ont un compte et les membres de la commission sont prévenus."
    : "Les personnes présentes qui ont un compte sont prévenues. Tous les comptes du comité pourront le lire.";
}
