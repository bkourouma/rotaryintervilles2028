// Empreinte de l'état lu par un écran avant une décision (valider, annuler) : rendue avec la
// vue, puis comparée dans la transaction qui écrit. Commune aux sponsors et au budget.
import { createHash } from "node:crypto";

import { z } from "zod";

import { erreurDeType, facultatif } from "@/server/validation/commun";

export const empreinteSchema = facultatif(
  z.string({ error: erreurDeType() }).max(64, { error: "Cette empreinte n’est pas valide." }),
);

/** `etat` : tout ce dont un changement doit faire refuser la décision, dans un ordre fixe. */
export function calculerEmpreinte(etat: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(etat)).digest("hex").slice(0, 32);
}
