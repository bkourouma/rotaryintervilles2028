import type { Metadata } from "next";

import { exigerCompte } from "@/components/admin/garde";
import { Pagination } from "@/components/admin/Pagination";
import {
  ActivitesVides,
  CadreActivites,
} from "@/components/admin/projet/activites/CadreActivites";
import { lireEcran } from "@/components/admin/projet/activites/donnees";
import { compterFiltres } from "@/components/admin/projet/activites/filtres";
import { ListeGroupee } from "@/components/admin/projet/activites/ListeGroupee";
import {
  decouperGroupes,
  GROUPEMENTS,
  LIBELLES_GROUPEMENT,
  regrouper,
} from "@/components/admin/projet/activites/regroupement";
import { Segments } from "@/components/admin/projet/activites/Segments";
import { CHEMINS_VUE } from "@/components/admin/projet/activites/vues";
import { accorder } from "@/components/admin/projet/socle/formats";
import {
  construireLien,
  lireChoix,
  lirePage,
  type ParametresUrl,
} from "@/components/admin/url";
import { aujourdhui } from "@/server/projet/dates";

export const metadata: Metadata = { title: "Activités" };

const PAR_PAGE = 25;

export default async function PageActivites({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const groupement = lireChoix(parametres, "groupe", GROUPEMENTS) ?? GROUPEMENTS[0];
  const ecran = await lireEcran();
  const { activites, filtres, profil } = ecran;
  const jour = aujourdhui();

  const { page, pages, groupes } = decouperGroupes(
    regrouper(activites, groupement, { jour, moi: profil.id }),
    lirePage(parametres),
    PAR_PAGE,
  );
  const lien = (groupe: string, rang = 1) =>
    construireLien(CHEMINS_VUE.liste, {
      groupe: groupe === GROUPEMENTS[0] ? undefined : groupe,
      page: rang,
    });
  const retour = lien(groupement, page);
  const retards = activites.filter(({ enRetard }) => enRetard).length;
  const total = `${accorder(activites.length, "activité")}${
    compterFiltres(filtres) > 0 ? " pour ces filtres" : ""
  }`;

  return (
    <CadreActivites
      vue="liste"
      titre="Activités"
      description={
        activites.length > 0
          ? `${total}${retards > 0 ? `, dont ${retards}\u00A0en retard` : ""}.`
          : undefined
      }
      ecran={ecran}
      retour={retour}
      reglage={
        activites.length > 0 ? (
          <Segments
            nom="Grouper par"
            visible
            repere="true"
            courant={groupement}
            segments={GROUPEMENTS.map((cle) => ({
              cle,
              libelle: LIBELLES_GROUPEMENT[cle],
              href: lien(cle),
            }))}
          />
        ) : null
      }
    >
      {activites.length > 0 ? (
        <>
          <ListeGroupee
            groupes={groupes}
            groupement={groupement}
            profil={profil}
            jour={jour}
            retour={retour}
          />
          <Pagination page={page} pages={pages} lien={(rang) => lien(groupement, rang)} />
        </>
      ) : (
        <ActivitesVides ecran={ecran} retour={retour} />
      )}
    </CadreActivites>
  );
}
