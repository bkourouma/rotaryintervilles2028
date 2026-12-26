// Éléments pas encore communiqués (« À FOURNIR ») : valeur nulle et libellé à afficher.
export const A_VENIR = "à venir";

export interface Renseignement<T = string> {
  valeur: T | null;
  libelle: string;
}

export function aVenir<T = string>(libelle: string = A_VENIR): Renseignement<T> {
  return { valeur: null, libelle };
}
