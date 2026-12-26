// GET /api/budget/arretes/[id]/export : un arrêté des comptes au format CSV.
import { lire } from "@/server/budget/arretes";
import { composerCsvCompteRendu } from "@/server/budget/export";
import { refuserHead, repondreExport } from "@/server/budget/routes";
import { identifiantSchema } from "@/server/budget/validation";
import { ErreurMetier } from "@/server/inscriptions/executer";

export function HEAD(): Response {
  return refuserHead();
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return repondreExport(async (profil) => {
    const lu = identifiantSchema.safeParse((await params).id);
    if (!lu.success) throw new ErreurMetier("Arrêté introuvable.");
    const arrete = await lire(profil, lu.data);
    return {
      ...composerCsvCompteRendu(arrete.compteRendu, arrete),
      nom: `daloa2028-arrete-${arrete.date}`,
      cible: arrete.id,
    };
  });
}
