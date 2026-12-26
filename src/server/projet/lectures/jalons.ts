// Liste de tous les jalons, visibles par tout compte actif.
import { db } from "@/server/db";

import { aujourdhui, comparerEcheances } from "../dates";
import { exiger, peutGererJalon, peutVoirJalon, type Profil } from "../droits";
import { assurerJalonsFeuilleDeRoute } from "../jalons/feuilleDeRoute";
import { CHAMPS_JALON, vueJalon, type VueJalon } from "./vues";

export interface JalonListe extends VueJalon {
  /** Toutes commissions confondues : un nombre, sans titre. */
  nombreActivites: number;
  droits: { gerer: boolean; supprimer: boolean };
}

export async function listerJalons(profil: Profil): Promise<{ jalons: JalonListe[] }> {
  exiger(peutVoirJalon(profil));
  await assurerJalonsFeuilleDeRoute(profil.id);
  const jour = aujourdhui();
  const jalons = await db.jalon.findMany({
    select: { ...CHAMPS_JALON, origine: true, _count: { select: { activites: true } } },
    orderBy: [{ titre: "asc" }, { id: "asc" }],
  });
  return {
    jalons: jalons.sort(comparerEcheances).map((jalon) => {
      const gerer = peutGererJalon(profil, jalon);
      const nombreActivites = jalon._count.activites;
      return {
        ...vueJalon(jalon, jour),
        nombreActivites,
        // Mêmes conditions que `jalons/gestion.ts`.
        droits: { gerer, supprimer: gerer && jalon.origine === null && nombreActivites === 0 },
      };
    }),
  };
}
