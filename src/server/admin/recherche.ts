// Recherche textuelle insensible à la casse et aux accents.
//
// Prisma sur SQLite n'offre pas `mode: "insensitive"` : `contains` devient un
// LIKE qui ne replie que la casse ASCII (« é » et « É » diffèrent), qui
// distingue « e » de « é » et qui n'échappe pas les jokers « % » et « _ ».
// Le filtrage textuel est donc fait ici, en mémoire, après les filtres exacts.
// Limite : le coût croît avec le nombre de dossiers ; convenable pour quelques
// milliers, à revoir (colonne normalisée indexée) au-delà.

export function normaliser(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function contient(valeur: string, recherche: string): boolean {
  return normaliser(valeur).includes(normaliser(recherche));
}

export interface Personne {
  nom: string;
  prenoms: string;
  email: string;
  telephone: string;
}

/** Numéro saisi avec ou sans espaces ni indicatif. */
function telephoneCorrespond(telephone: string, recherche: string): boolean {
  if (!/^[+\d\s.\-()]+$/.test(recherche)) return false;
  const chiffres = recherche.replace(/\D/g, "").replace(/^00/, "");
  return chiffres.length >= 3 && telephone.replace(/\D/g, "").includes(chiffres);
}

export function personneCorrespond(personne: Personne, recherche: string): boolean {
  const { nom, prenoms, email, telephone } = personne;
  return (
    [`${nom} ${prenoms}`, `${prenoms} ${nom}`, email].some((v) => contient(v, recherche)) ||
    telephoneCorrespond(telephone, recherche)
  );
}
