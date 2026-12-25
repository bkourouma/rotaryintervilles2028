// FormData vers objet : seuls les champs attendus sont lus. Module pur.
export const CHAMPS_CONTACT = [
  "nom",
  "prenoms",
  "email",
  "telephone",
  "sujet",
  "message",
  "siteWeb",
] as const;

export const CHAMPS_PARTENARIAT = [
  "organisation",
  "nomContact",
  "fonction",
  "email",
  "telephone",
  "formatInteret",
  "message",
  "siteWeb",
] as const;

/**
 * Un champ absent reste absent ; un fichier est ignoré. Les fins de ligne sont ramenées à un
 * seul caractère, comme le compte `maxlength` dans le navigateur.
 */
export function lireChamps(
  donnees: FormData,
  champs: readonly string[],
): Record<string, string> {
  const entree: Record<string, string> = {};
  for (const champ of champs) {
    const valeur = donnees.get(champ);
    if (typeof valeur === "string") entree[champ] = valeur.replace(/\r\n?/g, "\n");
  }
  return entree;
}
