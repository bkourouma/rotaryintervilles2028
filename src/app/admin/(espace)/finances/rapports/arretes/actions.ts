"use server";

import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { lienArrete } from "@/components/admin/finances/arretes/chemins";
import { FAITS_ARRETES } from "@/components/admin/finances/arretes/faits";
import { arreterComptes } from "@/server/budget/actions/arretes";

export async function arreter(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await arreterComptes({
    date: formulaire.get("date"),
    note: formulaire.get("note") ?? undefined,
  });
  return conclure(resultat, formulaire, FAITS_ARRETES["comptes-arretes"], {
    conserver: ["date", "note"],
    destination: ({ id }) => lienArrete(id),
  });
}
