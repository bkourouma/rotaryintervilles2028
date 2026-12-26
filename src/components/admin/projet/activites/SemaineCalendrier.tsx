import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import type { ResumeActivite } from "@/server/projet/lectures/vues";

import { construireLien } from "../../url";
import { ListeActivites } from "../socle/CarteActivite";
import { jourAvecSemaine } from "../socle/formats";
import { actionStatut } from "./actionStatut";
import styles from "./Calendrier.module.css";
import type { EcranActivites } from "./donnees";
import { LigneJalon, LigneReunion } from "./EntreesCalendrier";
import {
  type ContenuJour,
  joursDeSemaine,
  lundiDe,
  semaineVoisine,
  titreSemaine,
} from "./periodes";
import { CHEMINS_VUE } from "./vues";

interface PropsSemaine {
  semaine: string;
  jour: string;
  jours: ReadonlyMap<string, ContenuJour>;
  /** Activités qui traversent la semaine, échéance plus tard. */
  enCours: readonly ResumeActivite[];
  /** Prochaine échéance après la semaine, si elle est vide. */
  prochaine: string | null;
  profil: EcranActivites["profil"];
  retour: string;
}

const majuscule = (texte: string) => texte[0].toUpperCase() + texte.slice(1);

/** La semaine, jour par jour : seule vue du téléphone, détail de la grille sur ordinateur. */
export function SemaineCalendrier({
  semaine,
  jour,
  jours,
  enCours,
  prochaine,
  profil,
  retour,
}: PropsSemaine) {
  const lien = (lundi: string) => construireLien(CHEMINS_VUE.calendrier, { semaine: lundi });
  const precedente = semaineVoisine(semaine, -1);
  const suivante = semaineVoisine(semaine, 1);
  const remplis = joursDeSemaine(semaine).flatMap((date) => {
    const contenu = jours.get(date);
    return contenu ? [{ date, ...contenu }] : [];
  });
  const cartes = (activites: readonly ResumeActivite[], legende: string) => (
    <ListeActivites
      activites={activites}
      jour={jour}
      niveau={4}
      legende={legende}
      actions={actionStatut(profil, retour)}
    />
  );

  return (
    <section aria-labelledby="titre-semaine" className={styles.semaine}>
      <div className={styles.tete}>
        <Titre niveau={2} taille="s" id="titre-semaine">
          {titreSemaine(semaine)}
        </Titre>
        <nav aria-label="Changer de semaine" className={styles.deplacement}>
          {precedente ? (
            <Capsule
              href={lien(precedente)}
              scroll={false}
              couleur="lilas"
              taille="s"
              icone="retour"
            >
              Précédente
              <span className="lecteur-seul">, {titreSemaine(precedente).toLowerCase()}</span>
            </Capsule>
          ) : null}
          {suivante ? (
            <Capsule href={lien(suivante)} scroll={false} couleur="lilas" taille="s">
              Suivante
              <span className="lecteur-seul">, {titreSemaine(suivante).toLowerCase()}</span>
            </Capsule>
          ) : null}
          {lundiDe(jour) !== semaine ? (
            <Capsule
              href={CHEMINS_VUE.calendrier}
              scroll={false}
              couleur="lilas"
              taille="s"
              icone="point"
            >
              Aujourd’hui
            </Capsule>
          ) : null}
        </nav>
      </div>

      {remplis.map(({ date, jalons, reunions, activites }) => (
        // `tabIndex` : le lien d’une case de la grille amène ici le clavier aussi.
        <section
          key={date}
          id={`jour-${date}`}
          tabIndex={-1}
          aria-labelledby={`titre-${date}`}
          className={styles.jour}
        >
          <Titre niveau={3} taille="s" id={`titre-${date}`}>
            {majuscule(jourAvecSemaine(date))}
            {date === jour ? ", aujourd’hui" : null}
          </Titre>
          {jalons.length + reunions.length > 0 ? (
            <ul role="list" className={styles.lignes}>
              {jalons.map((jalon) => (
                <LigneJalon key={jalon.id} jalon={jalon} />
              ))}
              {reunions.map((reunion) => (
                <LigneReunion key={reunion.id} reunion={reunion} />
              ))}
            </ul>
          ) : null}
          {cartes(activites, `Activités du ${jourAvecSemaine(date)}`)}
        </section>
      ))}

      {remplis.length === 0 ? (
        <div className={styles.rien}>
          <p>Rien de prévu cette semaine.</p>
          {prochaine ? (
            <Capsule href={lien(lundiDe(prochaine))} taille="s">
              Prochaine échéance&nbsp;: {jourAvecSemaine(prochaine)}
            </Capsule>
          ) : null}
        </div>
      ) : null}

      {enCours.length > 0 ? (
        <section aria-labelledby="titre-en-cours" className={styles.jour}>
          <Titre niveau={3} taille="s" id="titre-en-cours">
            Aussi cette semaine, à finir plus tard
          </Titre>
          {cartes(enCours, "Activités à finir plus tard")}
        </section>
      ) : null}
    </section>
  );
}
