// GET /api/budget/export : le compte rendu financier courant au format CSV.
import { composerCsvCompteRendu } from "@/server/budget/export";
import { compteRendu } from "@/server/budget/rapports/lectures";
import { refuserHead, repondreExport } from "@/server/budget/routes";
import { aujourdhui } from "@/server/projet/dates";

export function HEAD(): Response {
  return refuserHead();
}

export async function GET(): Promise<Response> {
  return repondreExport(async (profil) => ({
    ...composerCsvCompteRendu((await compteRendu(profil)).compteRendu),
    nom: `daloa2028-compte-rendu-${aujourdhui()}`,
    cible: "budget",
  }));
}
