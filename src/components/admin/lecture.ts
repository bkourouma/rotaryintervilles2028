import type { Page } from "@/server/admin/pagination";
import type { Resultat } from "@/server/types";

import { exigerResultat } from "./garde";

/**
 * Lit une page de liste. Si elle n’existe plus (sa dernière ligne vient d’être traitée),
 * lit la dernière page qui reste.
 */
export async function lireListe<T>(
  page: number,
  lister: (page: number) => Promise<Resultat<Page<T>>>,
): Promise<Page<T>> {
  const lue = exigerResultat(await lister(page));
  if (lue.pages === 0 || page <= lue.pages) return lue;
  return exigerResultat(await lister(lue.pages));
}
