import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Lobe, type CouleurLobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import {
  appuis,
  bureau,
  libelleResponsableAVenir,
  poles,
  relaisLocalDaloa,
  sigles,
  transparence,
} from "@/content/comite";
import { evenement } from "@/content/evenement";
import { feuilleDeRoute } from "@/content/feuilleDeRoute";
import type { ProfilsPublics } from "@/server/profils/lectures";

import { couleurDuPole } from "./couleurs";
import { TracesPortraits } from "./Portrait";
import {
  ANCRE_SANS_COMMISSION,
  MembresSansCommission,
  PolesPresentes,
  TITRE_SANS_COMMISSION,
  Visages,
} from "./Profils";
import { presenter, type PoleSansProfil } from "./regroupement";
import styles from "./Comite.module.css";

const nombreCommissions = poles.reduce((total, pole) => total + pole.commissions.length, 0);

const TITRE_POLES = `${poles.length} pôles, ${nombreCommissions} commissions`;

/** Le bureau par fonctions, sans nom. */
function Bureau({ couleur = "jaune" }: { couleur?: CouleurLobe }) {
  return (
    <Lobe couleur={couleur} rive="B" className={styles.bureau} aria-labelledby="titre-bureau">
      <Titre niveau={2} id="titre-bureau">
        Le bureau
      </Titre>
      <ul role="list" className={styles.fonctions}>
        {bureau.map(({ fonction }) => (
          <li key={fonction}>
            <Texte as="span" taille="l" serre>
              {fonction}
            </Texte>
          </li>
        ))}
      </ul>
    </Lobe>
  );
}

/** Pôles et commissions, sans nom : tous, ou ceux qui n’ont pas encore de profil publié. */
function PolesSansProfil({
  titre,
  tailleTitre,
  poles,
}: {
  titre: string;
  /** « m » après des pôles qui ont des membres : ce titre ne doit pas les dominer. */
  tailleTitre?: "m";
  poles: PoleSansProfil[];
}) {
  return (
    <>
      <Titre niveau={2} taille={tailleTitre} id="titre-poles" className={styles.titrePoles}>
        {titre}
      </Titre>
      {poles.map(({ nom, rang, commissions }, place) => (
        <Lobe
          key={nom}
          as="div"
          forme={place % 2 === 0 ? "gauche" : "droite"}
          couleur={couleurDuPole(rang)}
          className={styles.pole}
        >
          <Titre niveau={3} taille="m">
            {nom}
          </Titre>
          <ul role="list" className={styles.commissions}>
            {commissions.map((commission) => (
              <li key={commission}>
                <Texte as="span" serre>
                  {commission}
                </Texte>
              </li>
            ))}
          </ul>
        </Lobe>
      ))}
    </>
  );
}

function FeuilleDeRoute() {
  return (
    <Lobe rive="C" className={styles.route} aria-labelledby="titre-route">
      <Titre niveau={2} id="titre-route">
        La feuille de route
      </Titre>
      <ol role="list" className={styles.etapes}>
        {feuilleDeRoute.map((etape) => (
          <li key={etape.titre}>
            <span className={styles.periode}>
              {etape.periode === "J+15" ? "J+15 après l’événement" : etape.periode}
            </span>
            <Texte serre>{etape.titre}</Texte>
            {etape.lieu ? (
              <Texte taille="s" serre>{`Lieu : ${etape.lieu.valeur ?? etape.lieu.libelle}`}</Texte>
            ) : null}
          </li>
        ))}
      </ol>
    </Lobe>
  );
}

function Fin() {
  return (
    <Lobe couleur="eau" rive="A" className={styles.fin} aria-labelledby="titre-comptes">
      <div className={styles.bloc}>
        <Titre niveau={2} id="titre-comptes">
          Des comptes contrôlés
        </Titre>
        <Texte taille="l">{transparence}</Texte>
      </div>
      <div className={styles.bloc}>
        <Titre niveau={2} taille="m">
          Le club porteur et ses appuis
        </Titre>
        <Texte taille="l">{`Le ${evenement.clubPorteur} porte l’événement.`}</Texte>
        <ul role="list" className={styles.appuis}>
          {appuis.map((appui) => (
            <li key={appui}>
              <Texte as="span" serre>
                {appui}
              </Texte>
            </li>
          ))}
        </ul>
        <Texte>{`Relais local à Daloa : ${relaisLocalDaloa.valeur ?? relaisLocalDaloa.libelle.toLowerCase()}.`}</Texte>
      </div>
      <div className={`${styles.bloc} ${styles.large}`}>
        <Titre niveau={2} taille="s">
          Les sigles
        </Titre>
        <ListeFaits
          faits={sigles.map(({ sigle, signification }) => ({ terme: sigle, fait: signification }))}
        />
      </div>
      <div className={styles.actions}>
        <Capsule href="/contact" taille="l">
          Écrire au comité
        </Capsule>
        <Capsule href="/partenaires" couleur="lilas" taille="l">
          Devenir partenaire
        </Capsule>
      </div>
    </Lobe>
  );
}

/**
 * Les membres publiés viennent en premier ; ce qui n’a pas encore de visage (bureau par
 * fonctions, pôles sans profil) suit. Sans aucun profil, la page présente le comité par
 * fonctions, sans nom.
 */
export function Comite({ profils }: { profils: ProfilsPublics }) {
  const presentation = presenter(profils);
  const { total, sansCommission, polesSansProfil } = presentation;
  const presentes = presentation.poles;
  const avecMembresSansCommission = sansCommission.length > 0;
  // Les pôles suivent l’ouverture sur la même eau, sans rivage entre les deux.
  const suite = total > 0 && !avecMembresSansCommission;

  const dernier = polesSansProfil.at(-1);

  const organisation = (
    <>
      <PolesPresentes poles={presentes} total={total} />
      {polesSansProfil.length > 0 ? (
        <PolesSansProfil
          titre={
            presentes.length === 0
              ? TITRE_POLES
              : polesSansProfil.length > 1
                ? "Les autres pôles"
                : "L’autre pôle"
          }
          tailleTitre={presentes.length > 0 ? "m" : undefined}
          poles={polesSansProfil}
        />
      ) : null}
    </>
  );

  return (
    <>
      <header className={`${styles.tete} ${suite ? styles.sansRive : ""}`.trim()}>
        <Titre niveau={1}>Le comité d’organisation</Titre>
        <Texte taille="l">
          {`Un bureau, ${poles.length} pôles et ${nombreCommissions} commissions préparent les ${evenement.nomCourt}.`}
        </Texte>
        {total === 0 ? (
          <Texte>{`Les noms des responsables : ${libelleResponsableAVenir}.`}</Texte>
        ) : (
          <>
            <TracesPortraits />
            <Visages presentation={presentation} />
          </>
        )}
      </header>

      {avecMembresSansCommission ? (
        <Lobe
          id={ANCRE_SANS_COMMISSION}
          couleur="jaune"
          rive="B"
          className={styles.sansCommission}
          aria-labelledby="titre-membres"
        >
          <Titre niveau={2} id="titre-membres">
            {TITRE_SANS_COMMISSION}
          </Titre>
          <MembresSansCommission fiches={sansCommission} total={total} />
        </Lobe>
      ) : total === 0 ? (
        <Bureau />
      ) : null}

      {suite ? (
        <div className={`${styles.poles} ${styles.suite}`}>{organisation}</div>
      ) : (
        <Lobe
          couleur="eau"
          rive="A"
          className={styles.poles}
          aria-labelledby={presentes.length === 0 ? "titre-poles" : undefined}
        >
          {organisation}
        </Lobe>
      )}

      {/* Après des membres publiés, le bureau suit les pôles, entre l’eau et la terre.
          Jaune, sauf après une presqu’île jaune. */}
      {total > 0 ? (
        <Bureau
          couleur={dernier && couleurDuPole(dernier.rang) === "jaune" ? "lilas" : "jaune"}
        />
      ) : null}
      <FeuilleDeRoute />
      <Fin />
    </>
  );
}
