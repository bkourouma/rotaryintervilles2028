// Affichage du budget : exécution, dépassement, approbateurs. Module pur.

interface PrevuEngage {
  prevuFcfa: number;
  engageFcfa: number;
  payeFcfa: number;
}

/**
 * Taux d’exécution : payé sur prévu, en pour cent. `null` sans prévision. L’arrondi ne montre
 * jamais 100 % avant que tout soit payé, ni 100 % quand le prévu est dépassé.
 */
export function tauxExecution({
  prevuFcfa,
  payeFcfa,
}: PrevuEngage): number | null {
  if (prevuFcfa <= 0) return null;
  const taux = (payeFcfa * 100) / prevuFcfa;
  return payeFcfa > prevuFcfa ? Math.ceil(taux) : Math.floor(taux);
}

/** Ce qui est engagé au-delà du prévu ; 0 tant que le prévu suffit. */
export function depassementFcfa({
  prevuFcfa,
  engageFcfa,
}: Omit<PrevuEngage, "payeFcfa">): number {
  return Math.max(engageFcfa - prevuFcfa, 0);
}

/** Remplissage de la barre, de 0 à 100. */
export function largeurBarre(montants: PrevuEngage): number {
  if (depassementFcfa(montants) > 0) return 100;
  return Math.min(tauxExecution(montants) ?? 0, 100);
}

export function libelleExecution(montants: PrevuEngage): string {
  const taux = tauxExecution(montants);
  if (taux !== null) return `Taux d’exécution\u00A0: ${taux}\u00A0%`;
  return montants.engageFcfa > 0
    ? "Dépenses sans montant prévu"
    : "Aucun montant prévu";
}

/** Les commissions qui ont des lignes ou des dépenses, puis les autres ; l’ordre est gardé. */
export function separerCommissions<
  T extends { lignes: readonly unknown[]; annuleFcfa: number },
>(commissions: readonly T[]): [suivies: T[], sansBudget: T[]] {
  const aBudget = (c: T) => c.lignes.length > 0 || c.annuleFcfa > 0;
  return [commissions.filter(aBudget), commissions.filter((c) => !aBudget(c))];
}

export interface CompteApprobateur {
  role: string;
  actif: boolean;
  tresorerie: boolean;
}

/** `null` s’il y a au moins deux approbateurs actifs, dont un administrateur. */
export function messageApprobateurs(
  comptes: readonly CompteApprobateur[],
): string | null {
  const actifs = comptes.filter((compte) => compte.actif);
  const administrateurs = actifs.filter(
    ({ role }) => role === "ADMINISTRATEUR",
  ).length;
  const approbateurs = actifs.filter(
    ({ role, tresorerie }) => role === "ADMINISTRATEUR" || tresorerie,
  ).length;
  if (approbateurs >= 2 && administrateurs >= 1) return null;

  const manques: string[] = [];
  if (administrateurs === 0) manques.push("aucun administrateur n’est actif");
  if (approbateurs === 0) manques.push("aucun compte actif ne peut approuver");
  else if (approbateurs === 1)
    manques.push("un seul compte actif peut approuver");
  return `Il faut au moins deux comptes actifs qui peuvent approuver (administrateur ou trésorerie), dont un administrateur. Aujourd’hui, ${manques.join(" et ")}.`;
}
