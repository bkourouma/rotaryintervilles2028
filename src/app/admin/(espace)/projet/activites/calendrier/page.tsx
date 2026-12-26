import type { Metadata } from "next";
import Link from "next/link";

import { CHAMP_RETOUR } from "@/components/admin/etatFormulaire";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { basculerFiltre } from "@/components/admin/projet/activites/actions";
import { CadreActivites } from "@/components/admin/projet/activites/CadreActivites";
import styles from "@/components/admin/projet/activites/Calendrier.module.css";
import { lireEcran } from "@/components/admin/projet/activites/donnees";
import { compterFiltres } from "@/components/admin/projet/activites/filtres";
import { MoisCalendrier } from "@/components/admin/projet/activites/MoisCalendrier";
import {
  enCoursPendant,
  estAuMois,
  jourDe,
  lireCadre,
  lundiDe,
  prochaineEcheance,
  rangerParJour,
} from "@/components/admin/projet/activites/periodes";
import { SemaineCalendrier } from "@/components/admin/projet/activites/SemaineCalendrier";
import { CHEMINS_VUE } from "@/components/admin/projet/activites/vues";
import { accorder } from "@/components/admin/projet/socle/formats";
import { construireLien, type ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { lireCalendrier } from "@/server/projet/actions/lectures";
import { ajouterJours, aujourdhui } from "@/server/projet/dates";

export const metadata: Metadata = { title: "Calendrier des activités" };

export default async function PageCalendrierActivites({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const jour = aujourdhui();
  const { mois, semaine, du, au } = lireCadre(await searchParams, jour);
  const [ecran, calendrier] = await Promise.all([
    lireEcran(),
    lireCalendrier({ du, au }).then(exigerResultat),
  ]);
  const { filtres, profil } = ecran;
  const retour = construireLien(CHEMINS_VUE.calendrier, { mois, semaine });

  // Les activités du calendrier sont celles que la liste retient, ni plus ni moins. Jalons et
  // réunions ne suivent que la commission, avec ce qui concerne tout le comité.
  const retenues = new Set(ecran.activites.map(({ id }) => id));
  const activites = calendrier.activites.filter(({ id }) => retenues.has(id));
  const concerne = ({ commission }: { commission: string | null }) =>
    !filtres.commission || commission === null || commission === filtres.commission;
  const jalons = calendrier.jalons.filter(concerne);
  const jours = rangerParJour({
    activites,
    jalons,
    reunions: calendrier.reunions.filter(concerne),
  });

  const sansDate = ecran.activites.filter(
    (activite) => jourDe(activite) === null && activite.statut !== "ANNULEE",
  ).length;
  const annulees = ecran.activites.filter(({ statut }) => statut === "ANNULEE").length;
  const retards = ecran.activites.filter(
    ({ enRetard, echeance }) => enRetard && echeance !== null && echeance < semaine,
  ).length;
  const semaineCourante = lundiDe(jour) === semaine;

  return (
    <CadreActivites
      vue="calendrier"
      titre="Calendrier des activités"
      description="Chaque activité est au jour de son échéance."
      ecran={ecran}
      retour={retour}
    >
      <div className={styles.calendrier}>
        {semaineCourante && retards > 0 && !filtres.enRetard ? (
          <form action={basculerFiltre} className={styles.retards}>
            <input type="hidden" name={CHAMP_RETOUR} value={CHEMINS_VUE.liste} />
            <input type="hidden" name="bascule" value="enRetard" />
            <p>{accorder(retards, "activité")} en retard avant cette semaine.</p>
            <Capsule type="submit" couleur="corail" taille="s" icone="point">
              Voir les retards
            </Capsule>
          </form>
        ) : null}
        <MoisCalendrier
          mois={mois}
          semaine={semaine}
          jour={jour}
          jours={jours}
          sansJour={jalons.filter(
            (jalon) => estAuMois(jalon) && jalon.echeance === mois,
          )}
        />
        <SemaineCalendrier
          semaine={semaine}
          jour={jour}
          jours={jours}
          enCours={enCoursPendant(activites, semaine)}
          prochaine={prochaineEcheance(ecran.activites, ajouterJours(semaine, 6))}
          profil={profil}
          retour={retour}
        />
        <div className={styles.notes}>
          {compterFiltres(filtres) > 0 ? (
            <p>
              Les filtres portent sur les activités. Les jalons et les réunions ne suivent que la
              commission choisie.
            </p>
          ) : null}
          {sansDate > 0 ? (
            <div className={styles.sansDate}>
              <p>
                {accorder(sansDate, "activité")} sans date n’{sansDate > 1 ? "ont" : "a"} pas de
                place au calendrier.
              </p>
              <Link href={CHEMINS_VUE.liste}>Voir la liste</Link>
            </div>
          ) : null}
          {annulees > 0 ? <p>Les activités annulées ne figurent pas au calendrier.</p> : null}
        </div>
      </div>
    </CadreActivites>
  );
}
