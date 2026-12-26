import { telephoneSchema } from "@/server/validation/commun";

/**
 * Vrai si le numéro est déjà normalisé en E.164 (`+…`), selon la règle des formulaires
 * (+225 suivi de 10 chiffres). Rien n'est corrigé ici : un numéro mal enregistré
 * enverrait le message à quelqu'un d'autre.
 */
export function estE164(numero: string): boolean {
  const lu = telephoneSchema.safeParse(numero);
  return lu.success && lu.data === numero;
}
