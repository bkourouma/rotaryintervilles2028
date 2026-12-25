// Tri et découpage des dossiers quand l'ordre voulu n'est pas celui du moteur (plus récents).
import type { Page } from "@/server/admin/pagination";

import type { Tri } from "../recherche/filtres";

interface Triable {
  id: string;
  payeurNom: string;
  payeurPrenoms: string;
  montantTotalFcfa: number;
  createdAt: Date;
}

const comparer = new Intl.Collator("fr", { sensitivity: "base" }).compare;
const recents = (a: Triable, b: Triable) =>
  b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

const ORDRES: Record<Tri, (a: Triable, b: Triable) => number> = {
  recents,
  anciens: (a, b) => -recents(a, b),
  nom: (a, b) =>
    comparer(a.payeurNom, b.payeurNom) ||
    comparer(a.payeurPrenoms, b.payeurPrenoms) ||
    recents(a, b),
  montant: (a, b) => b.montantTotalFcfa - a.montantTotalFcfa || recents(a, b),
};

export function trier<T extends Triable>(elements: readonly T[], tri: Tri): T[] {
  return [...elements].sort(ORDRES[tri]);
}

/** Découpe une page ; au-delà de la dernière, rend la dernière. */
export function decouper<T>(elements: readonly T[], page: number, parPage: number): Page<T> {
  const pages = Math.ceil(elements.length / parPage);
  const retenue = Math.max(1, Math.min(page, pages));
  return {
    elements: elements.slice((retenue - 1) * parPage, retenue * parPage),
    total: elements.length,
    page: retenue,
    parPage,
    pages,
  };
}

/** Plus gros lot lu pour trier : au-delà, l'écran le signale. */
export const PLAFOND_TRI = 2000;
const TAILLE_LOT = 100;

/** Rassemble les pages du moteur (des plus récents aux plus anciens), jusqu'au plafond. */
export async function rassembler<T extends { id: string }>(
  lire: (page: number, parPage: number) => Promise<Page<T>>,
  plafond = PLAFOND_TRI,
): Promise<{ elements: T[]; total: number; tronque: boolean }> {
  // Par identifiant : une inscription arrivée pendant la lecture décale les pages.
  const lus = new Map<string, T>();
  let total = 0;
  for (let page = 1; lus.size < plafond; page += 1) {
    const lot = await lire(page, TAILLE_LOT);
    total = lot.total;
    for (const element of lot.elements) lus.set(element.id, element);
    if (page >= lot.pages) break;
  }
  const elements = [...lus.values()].slice(0, plafond);
  return { elements, total, tronque: total > plafond };
}
