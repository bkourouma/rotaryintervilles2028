import Link from "next/link";

import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { estClos, LIBELLES_STATUT_ACTIVITE } from "@/server/projet/constantes";
import type { ResumeActivite, VueJalon } from "@/server/projet/lectures/vues";

import { construireLien } from "../../url";
import { lienActivite } from "../socle/CarteActivite";
import { jourAvecSemaine } from "../socle/formats";
import styles from "./Calendrier.module.css";
import { LigneJalon, lienReunion, LIEN_JALONS } from "./EntreesCalendrier";
import {
  compterContenu,
  type ContenuJour,
  grilleDuMois,
  lundiDe,
  moisDe,
  moisVoisin,
  titreMois,
} from "./periodes";
import { CHEMINS_VUE } from "./vues";

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
/** Titres montrés par case ; le reste se lit dans la semaine. */
const PAR_CASE = 3;

/** Lien vers un jour de la semaine détaillée, sous la grille. */
export const lienJour = (mois: string, jour: string) =>
  `${construireLien(CHEMINS_VUE.calendrier, { mois, semaine: lundiDe(jour) })}#jour-${jour}`;

function etatDe({ statut, enRetard }: ResumeActivite) {
  if (enRetard) return { ton: "alerte", libelle: "en retard" };
  const libelle = LIBELLES_STATUT_ACTIVITE[statut].toLowerCase();
  if (statut === "BLOQUEE") return { ton: "alerte", libelle };
  if (statut === "EN_COURS") return { ton: "cours", libelle };
  return { ton: estClos(statut) ? "clos" : "attente", libelle };
}

function Entrees({ contenu: { jalons, reunions, activites } }: { contenu: ContenuJour }) {
  const entrees = [
    ...jalons.map(({ id, titre }) => ({
      cle: `jalon-${id}`,
      href: LIEN_JALONS,
      ton: "jalon",
      nature: "Jalon",
      titre,
    })),
    ...reunions.map(({ id, titre }) => ({
      cle: `reunion-${id}`,
      href: lienReunion(id),
      ton: "reunion",
      nature: "Réunion",
      titre,
    })),
    ...activites.map((activite) => {
      const { ton, libelle } = etatDe(activite);
      return {
        cle: activite.id,
        href: lienActivite(activite.id),
        ton,
        nature: libelle[0].toUpperCase() + libelle.slice(1),
        titre: activite.titre,
      };
    }),
  ];
  // Une seule entrée de trop se montre plutôt que d’être annoncée.
  const montrees = entrees.length === PAR_CASE + 1 ? entrees : entrees.slice(0, PAR_CASE);
  const reste = entrees.length - montrees.length;
  return (
    <ul role="list" className={styles.entrees}>
      {montrees.map(({ cle, href, ton, nature, titre }) => (
        <li key={cle}>
          <Link href={href} prefetch={false} className={styles.entree} data-ton={ton}>
            <span className={styles.nature}>{nature}</span>
            <span className={styles.intitule}>{titre}</span>
          </Link>
        </li>
      ))}
      {reste > 0 ? (
        <li className={styles.reste}>
          et {reste} {reste > 1 ? "autres" : "autre"}
        </li>
      ) : null}
    </ul>
  );
}

interface PropsMois {
  mois: string;
  semaine: string;
  jour: string;
  jours: ReadonlyMap<string, ContenuJour>;
  /** Jalons du mois sans jour précis. */
  sansJour: readonly VueJalon[];
}

/** Grille du mois, à partir de 64rem. Sur téléphone, seuls restent les jalons sans jour. */
export function MoisCalendrier({ mois, semaine, jour, jours, sansJour }: PropsMois) {
  const precedent = moisVoisin(mois, -1);
  const suivant = moisVoisin(mois, 1);
  const lien = (vers: string) => construireLien(CHEMINS_VUE.calendrier, { mois: vers });
  return (
    <section
      aria-labelledby="titre-mois"
      className={styles.mois}
      data-vide={sansJour.length === 0 || undefined}
    >
      <div className={styles.tete}>
        <Titre niveau={2} taille="m" id="titre-mois">
          {titreMois(mois)}
        </Titre>
        <nav aria-label="Changer de mois" className={styles.deplacement}>
          {precedent ? (
            <Capsule href={lien(precedent)} scroll={false} couleur="lilas" taille="s" icone="retour">
              {titreMois(precedent)}
            </Capsule>
          ) : null}
          {suivant ? (
            <Capsule href={lien(suivant)} scroll={false} couleur="lilas" taille="s">
              {titreMois(suivant)}
            </Capsule>
          ) : null}
          {moisDe(jour) !== mois ? (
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

      {sansJour.length > 0 ? (
        <div className={styles.sansJour}>
          <p>{sansJour.length > 1 ? "Jalons du mois" : "Jalon du mois"}, sans jour précis&nbsp;:</p>
          <ul role="list">
            {sansJour.map((jalon) => (
              <LigneJalon key={jalon.id} jalon={jalon} titreSeul />
            ))}
          </ul>
        </div>
      ) : null}

      <table className={styles.grille}>
        <caption className="lecteur-seul">
          Activités, jalons et réunions, {titreMois(mois).toLowerCase()}
        </caption>
        <thead>
          <tr>
            {JOURS.map((nom) => (
              <th key={nom} scope="col">
                {nom}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grilleDuMois(mois).map((semaineDuMois) => (
            <tr key={semaineDuMois[0]} data-montree={semaineDuMois[0] === semaine || undefined}>
              {semaineDuMois.map((date) => {
                const contenu = jours.get(date);
                const numero = Number(date.slice(8));
                const visible = numero === 1 ? "1er" : String(numero);
                return (
                  <td key={date} data-hors={moisDe(date) !== mois || undefined}>
                    {contenu ? (
                      <Link href={lienJour(mois, date)} prefetch={false} className={styles.date}>
                        <span
                          className={styles.numero}
                          aria-hidden="true"
                          data-aujourdhui={date === jour || undefined}
                        >
                          {visible}
                        </span>
                        <span className="lecteur-seul">
                          {date === jour ? "Aujourd’hui, " : ""}
                          {jourAvecSemaine(date)}
                          {"\u00A0: "}
                        </span>
                        <span className={styles.compte}>{compterContenu(contenu)}</span>
                      </Link>
                    ) : (
                      <span className={styles.date}>
                        <span
                          className={styles.numero}
                          data-aujourdhui={date === jour || undefined}
                        >
                          {date === jour ? (
                            <span className="lecteur-seul">Aujourd’hui, </span>
                          ) : null}
                          {visible}
                        </span>
                      </span>
                    )}
                    {contenu ? <Entrees contenu={contenu} /> : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
