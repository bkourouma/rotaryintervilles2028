// Calcul des montants à partir du seul contenu de l'édition.
import { formules, type CodeFormule } from "@/content/formules";

export { COTISATION_CLUB_FCFA } from "@/content/formules";

export function tarifDeFormule(code: CodeFormule): number {
  const formule = formules.find((f) => f.code === code);
  if (!formule) throw new RangeError(`Formule inconnue : ${String(code)}`);
  return formule.tarifFcfa;
}

export function totalParticipants(
  participants: readonly { formule: CodeFormule }[],
): number {
  return participants.reduce((total, p) => total + tarifDeFormule(p.formule), 0);
}
