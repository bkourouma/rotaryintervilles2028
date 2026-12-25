import { pourquoiDaloa, type PourquoiDaloa } from "@/content/evenement";

/** Une raison de venir à Daloa, retrouvée par son code. */
export function raison(code: PourquoiDaloa["code"]): PourquoiDaloa {
  const trouvee = pourquoiDaloa.find((entree) => entree.code === code);
  if (!trouvee) throw new Error(`Raison absente de pourquoiDaloa : ${code}`);
  return trouvee;
}
