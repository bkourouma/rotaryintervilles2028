import type { Metadata } from "next";

import { exigerCompte } from "@/components/admin/garde";
import {
  ActivitesVides,
  CadreActivites,
} from "@/components/admin/projet/activites/CadreActivites";
import { colonneOuverte, repartir } from "@/components/admin/projet/activites/colonnes";
import { lireEcran } from "@/components/admin/projet/activites/donnees";
import { compterFiltres } from "@/components/admin/projet/activites/filtres";
import { Tableau } from "@/components/admin/projet/activites/Tableau";
import { CHEMINS_VUE } from "@/components/admin/projet/activites/vues";
import { accorder } from "@/components/admin/projet/socle/formats";
import { construireLien, lireChoix, type ParametresUrl } from "@/components/admin/url";
import { STATUTS_ACTIVITE } from "@/server/projet/constantes";
import { aujourdhui } from "@/server/projet/dates";

export const metadata: Metadata = { title: "Tableau des activités" };

export default async function PageTableauActivites({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const demandee = lireChoix(await searchParams, "colonne", STATUTS_ACTIVITE);
  const ecran = await lireEcran();
  const { activites, filtres, profil } = ecran;
  const retour = construireLien(CHEMINS_VUE.tableau, { colonne: demandee });
  const colonnes = repartir(activites);

  return (
    <CadreActivites
      vue="tableau"
      titre="Tableau des activités"
      description={
        activites.length > 0
          ? `${accorder(activites.length, "activité")} par statut${
              compterFiltres(filtres) > 0 ? ", pour ces filtres" : ""
            }.`
          : undefined
      }
      ecran={ecran}
      retour={retour}
    >
      {activites.length > 0 ? (
        <Tableau
          colonnes={colonnes}
          ouverte={colonneOuverte(colonnes, demandee)}
          profil={profil}
          jour={aujourdhui()}
          retour={retour}
        />
      ) : (
        <ActivitesVides ecran={ecran} retour={retour} />
      )}
    </CadreActivites>
  );
}
