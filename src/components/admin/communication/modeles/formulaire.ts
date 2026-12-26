// Lecture du formulaire d’un modèle. Module pur : le moteur valide.
const CHAMPS = [
  "nom",
  "canal",
  "categorie",
  "objet",
  "corps",
  "modeleMetaNom",
  "modeleMetaLangue",
] as const;

export const CHAMPS_MODELE: readonly string[] = CHAMPS;

export function lireFormulaireModele(formulaire: FormData) {
  const lus = CHAMPS.map((champ) => {
    const valeur = formulaire.get(champ);
    // Un navigateur envoie « \r\n » : le moteur compterait deux caractères par saut de ligne.
    return [champ, typeof valeur === "string" ? valeur.replace(/\r\n?/g, "\n") : ""];
  });
  return Object.fromEntries(lus) as Record<(typeof CHAMPS)[number], string>;
}
