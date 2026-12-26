// Logique d’affichage et lecture des formulaires du suivi d’une entreprise. Module pur.
import type { SigneMarque, TonMarque } from "@/components/admin/Statut";
import { accorder } from "@/components/admin/format";
import { formaterJour } from "@/server/projet/dates";
import type { StatutContrepartie } from "@/server/sponsors/constantes";

/** Échanges montrés d’emblée ; les autres sont repliés. */
export const ECHANGES_VISIBLES = 5;

/** Sépare une liste déjà rangée du plus récent au plus ancien. */
export function separerRecents<T>(liste: readonly T[], visibles = ECHANGES_VISIBLES) {
  return { recents: liste.slice(0, visibles), anciens: liste.slice(visibles) };
}

export function nomContact({ prenoms, nom }: { prenoms: string | null; nom: string }): string {
  return prenoms ? `${prenoms} ${nom}` : nom;
}

interface Repere {
  ton: TonMarque;
  signe: SigneMarque;
  texte: string;
}

/** Où en est la relance d’un échange ; `null` s’il n’en a pas. */
export function repereRelance(echange: {
  relanceLe: string | null;
  relanceFaite: boolean;
  relanceDue: boolean;
}): Repere | null {
  const { relanceLe, relanceFaite, relanceDue } = echange;
  if (!relanceLe) return null;
  const jour = formaterJour(relanceLe);
  if (relanceFaite) {
    return { ton: "terre", signe: "coche", texte: `Relance du ${jour} faite` };
  }
  return relanceDue
    ? { ton: "corail", signe: "attention", texte: `Relance à faire, prévue le ${jour}` }
    : { ton: "eau", signe: "horloge", texte: `Relance prévue le ${jour}` };
}

export const REPERES_CONTREPARTIE: Record<StatutContrepartie, Omit<Repere, "texte">> = {
  A_FAIRE: { ton: "eau", signe: "horloge" },
  EN_COURS: { ton: "bleu", signe: "fleche" },
  FAITE: { ton: "terre", signe: "coche" },
};

/** Nombre de jours de `debut` à `fin` (« AAAA-MM-JJ »). */
export function joursEntre(debut: string, fin: string): number {
  return Math.round((Date.parse(fin) - Date.parse(debut)) / 86_400_000);
}

/** L’échéance en toutes lettres ; le retard est dit, pas seulement coloré. */
export function phraseEcheance(
  { echeance, enRetard }: { echeance: string | null; enRetard: boolean },
  jour: string,
): string {
  if (!echeance) return "Sans échéance.";
  const date = formaterJour(echeance);
  if (!enRetard) return `Échéance\u00A0: ${date}.`;
  const retard = accorder(joursEntre(echeance, jour), "jour");
  return `En retard de ${retard}\u00A0: l’échéance était le ${date}.`;
}

/**
 * Choix d’un responsable. Celui qui n’a plus accès reste proposé : sans lui, enregistrer
 * la fiche l’effacerait sans le dire.
 */
export function optionsResponsable(
  porteurs: readonly { id: string; nom: string }[],
  actuel: { id: string; nom: string } | null = null,
) {
  const options = porteurs.map(({ id, nom }) => ({ valeur: id, libelle: nom }));
  if (actuel && !porteurs.some(({ id }) => id === actuel.id)) {
    options.push({ valeur: actuel.id, libelle: `${actuel.nom} (n’a plus accès)` });
  }
  return options;
}

export const texte = (formulaire: FormData, nom: string): string => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

export const CHAMPS_CONTACT = ["nom", "prenoms", "fonction", "email", "telephone"] as const;
export const CHAMPS_ECHANGE = ["date", "type", "resume", "prochaineAction", "relanceLe"] as const;
export const CHAMPS_ACTIVITE = ["titre", "description", "echeance", "priorite"] as const;
export const CHAMPS_CONTREPARTIE = ["libelle", "echeance", "responsableId", "statut"] as const;

/** Les champs nommés du formulaire ; un champ absent vaut une saisie vide. */
export function saisie<C extends string>(
  formulaire: FormData,
  champs: readonly C[],
): Record<C, string> {
  return Object.fromEntries(champs.map((c) => [c, texte(formulaire, c)])) as Record<C, string>;
}
