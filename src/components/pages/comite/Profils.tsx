import { useId, type CSSProperties } from "react";

import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { Etiquette } from "@/components/ui/Etiquette";
import { Rivage } from "@/components/ui/Rivage";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";

import { couleurDuPole } from "./couleurs";
import { Portrait } from "./Portrait";
import type { CommissionPresentee, Fiche, PolePresente, Presentation, Renvoi } from "./regroupement";
import styles from "./Profils.module.css";

const ID_SOMMAIRE = "sommaire-comite";
export const ANCRE_SANS_COMMISSION = "membres-du-comite";
export const TITRE_SANS_COMMISSION = "Membres du comité";
const LIBELLE_RESPONSABLE = "Responsable";

/** À partir de là, la page s’ouvre sur tous les visages et un sommaire. */
const SEUIL_VISAGES = 8;
/** Jusque-là, chaque membre a un grand portrait et sa biographie est dépliée. */
const SEUIL_GRANDS_PORTRAITS = 3;

type Densite = "rare" | "moyenne" | "dense";

function densiteDe(total: number): Densite {
  if (total <= SEUIL_GRANDS_PORTRAITS) return "rare";
  return total <= 15 ? "moyenne" : "dense";
}

/** Nombre de colonnes, entre deux bornes, qui remplit le mieux la dernière rangée. */
export function colonnesPleines(total: number, [min, max]: readonly [number, number]): number {
  const remplissage = (colonnes: number) => (total % colonnes || colonnes) / colonnes;
  let choix = max;
  for (let colonnes = max - 1; colonnes >= min; colonnes--) {
    if (remplissage(colonnes) > remplissage(choix)) choix = colonnes;
  }
  return choix;
}
const BORNES_COLONNES = {
  moyenne: { telephone: [4, 5], tablette: [6, 7], ordinateur: [6, 8] },
  dense: { telephone: [5, 6], tablette: [8, 10], ordinateur: [10, 13] },
} as const;

const teinte = (couleur: string) => ({ "--teinte": `var(--${couleur})` }) as CSSProperties;

const COULEUR_SANS_COMMISSION = "lilas";

/** Biographie dépliée sans JavaScript. Texte brut : les retours à la ligne sont gardés. */
function Biographie({ fiche, couleur, ouverte }: { fiche: Fiche; couleur: string; ouverte: boolean }) {
  return (
    <details className={styles.biographie} open={ouverte}>
      <summary className={`${capsule.capsule} ${capsule[couleur]} ${capsule.s} ${styles.commande}`}>
        <span className={capsule.libelle}>
          Biographie<span className="lecteur-seul">{` de ${fiche.nom}`}</span>
        </span>
        <span className={capsule.pastille} aria-hidden="true">
          <svg viewBox="0 0 18 18">
            <path d="M4 7l5 5 5-5" />
          </svg>
        </span>
      </summary>
      <Texte className={styles.texte}>{fiche.biographie}</Texte>
    </details>
  );
}

const TAILLES_IMAGE: Record<Densite, { responsable: string; membre: string }> = {
  rare: {
    responsable: "(min-width: 64rem) 26rem, (min-width: 48rem) 36vw, 74vw",
    membre: "(min-width: 64rem) 26rem, (min-width: 48rem) 36vw, 74vw",
  },
  moyenne: {
    responsable: "(min-width: 64rem) 16rem, (min-width: 48rem) 13rem, 54vw",
    membre: "(min-width: 64rem) 9rem, 7rem",
  },
  dense: {
    responsable: "(min-width: 64rem) 13rem, (min-width: 48rem) 11rem, 9rem",
    membre: "(min-width: 64rem) 9rem, 7rem",
  },
};

function Membre({
  fiche,
  rang,
  niveau,
  densite,
  couleur,
}: {
  fiche: Fiche;
  rang: number;
  niveau: 3 | 4;
  densite: Densite;
  couleur: string;
}) {
  return (
    <li
      id={fiche.ancre}
      className={`${styles.membre} ${fiche.responsable ? styles.responsable : ""}`.trim()}
    >
      <Portrait
        photoId={fiche.photoId}
        nom={fiche.nom}
        rang={rang}
        sizes={TAILLES_IMAGE[densite][fiche.responsable ? "responsable" : "membre"]}
        className={styles.portrait}
      />
      <div className={styles.identite}>
        <Titre niveau={niveau} className={styles.nom}>
          {fiche.nom}
        </Titre>
        {fiche.responsable ? (
          <Etiquette couleur="bleu">{LIBELLE_RESPONSABLE}</Etiquette>
        ) : null}
        <Texte serre className={styles.fonction}>
          {fiche.fonction}
        </Texte>
        {fiche.club ? (
          <Texte taille="s" serre>
            {fiche.club}
          </Texte>
        ) : null}
        {fiche.autresCommissions.length > 0 ? (
          <Texte taille="s" serre>
            {`Aussi en commission : ${fiche.autresCommissions.join(", ")}`}
          </Texte>
        ) : null}
      </div>
      <Biographie fiche={fiche} couleur={couleur} ouverte={densite === "rare"} />
    </li>
  );
}

function Membres({
  fiches,
  ...reste
}: {
  fiches: Fiche[];
  niveau: 3 | 4;
  densite: Densite;
  couleur: string;
}) {
  return (
    <ul role="list" className={styles.membres}>
      {fiches.map((fiche, rang) => (
        <Membre key={fiche.ancre} fiche={fiche} rang={rang} {...reste} />
      ))}
    </ul>
  );
}

/** Un membre déjà présenté dans une autre commission : un visage, un nom, et le chemin. */
function Renvois({ renvois }: { renvois: Renvoi[] }) {
  // Une même personne est rappelée dans plusieurs commissions : l’identifiant est propre à la liste.
  const liste = useId();
  return (
    <ul role="list" className={styles.renvois}>
      {renvois.map(({ ancre, nom, photoId, responsable, commissionDeLaFiche }, rang) => (
        <li key={ancre}>
          <a href={`#${ancre}`} className={styles.renvoi} aria-labelledby={`${liste}${ancre}`}>
            <Portrait photoId={photoId} nom={nom} rang={rang + 1} sizes="4rem" />
            <span id={`${liste}${ancre}`}>
              <Texte as="span" serre className={styles.nomRenvoi}>
                {nom}
              </Texte>{" "}
              <Texte as="span" taille="s" serre>
                {`${responsable ? `${LIBELLE_RESPONSABLE}. ` : ""}Sa fiche : ${commissionDeLaFiche}`}
              </Texte>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Commission({
  commission: { nom, fiches, renvois },
  densite,
  couleur,
}: {
  commission: CommissionPresentee;
  densite: Densite;
  couleur: string;
}) {
  return (
    <div className={styles.commission}>
      <Titre niveau={3} className={styles.nomCommission}>
        {nom}
      </Titre>
      <div className={styles.gens}>
        {fiches.length > 0 ? (
          <Membres fiches={fiches} niveau={4} densite={densite} couleur={couleur} />
        ) : null}
        {renvois.length > 0 ? <Renvois renvois={renvois} /> : null}
      </div>
    </div>
  );
}

function Pole({ pole, rang, total }: { pole: PolePresente; rang: number; total: number }) {
  const couleur = couleurDuPole(pole.rang);
  const aDroite = rang % 2 === 1;
  const { commissionsSansProfil: autres } = pole;
  const avecSommaire = total >= SEUIL_VISAGES;
  return (
    <section
      id={pole.ancre}
      className={`${styles.pole} ${styles[densiteDe(total)]}`}
      style={teinte(couleur)}
      aria-labelledby={`titre-${pole.ancre}`}
    >
      <div className={`${styles.cap} ${aDroite ? styles.capDroit : ""}`.trim()}>
        <Rivage
          forme="grandePresquileLongue"
          couleur={couleur}
          etire
          miroir={aDroite}
          className={styles.trace}
        />
        <Titre niveau={2} taille="m" id={`titre-${pole.ancre}`}>
          {pole.nom}
        </Titre>
      </div>
      <div className={styles.commissions}>
        {pole.commissions.map((commission) => (
          <Commission
            key={commission.nom}
            commission={commission}
            densite={densiteDe(total)}
            couleur={couleur}
          />
        ))}
        {autres.length > 0 || avecSommaire ? (
          <div>
            {autres.length > 0 ? (
              <Texte>
                {`${autres.length > 1 ? "Autres commissions" : "Autre commission"} du pôle : ${autres.join(", ")}.`}
              </Texte>
            ) : null}
            {avecSommaire ? (
              <a href={`#${ID_SOMMAIRE}`} className={styles.retour}>
                Revenir au sommaire du comité
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function PolesPresentes({ poles, total }: { poles: PolePresente[]; total: number }) {
  return poles.map((pole, rang) => <Pole key={pole.ancre} pole={pole} rang={rang} total={total} />);
}

export function MembresSansCommission({ fiches, total }: { fiches: Fiche[]; total: number }) {
  return (
    <div className={styles[densiteDe(total)]} style={teinte(COULEUR_SANS_COMMISSION)}>
      <Membres
        fiches={fiches}
        niveau={3}
        densite={densiteDe(total)}
        couleur={COULEUR_SANS_COMMISSION}
      />
    </div>
  );
}

/** Tout le comité d’un coup d’œil : chaque visage mène à sa fiche. */
export function Visages({ presentation }: { presentation: Presentation }) {
  const { total, sansCommission, poles } = presentation;
  if (total < SEUIL_VISAGES) return null;
  const visages = [
    ...sansCommission.map((fiche) => ({ fiche, couleur: COULEUR_SANS_COMMISSION })),
    ...poles.flatMap(({ rang, commissions }) =>
      commissions.flatMap(({ fiches }) =>
        fiches.map((fiche) => ({ fiche, couleur: couleurDuPole(rang) })),
      ),
    ),
  ];
  const sommaire = [
    ...(sansCommission.length > 0
      ? [{ ancre: ANCRE_SANS_COMMISSION, nom: TITRE_SANS_COMMISSION, couleur: "jaune" }]
      : []),
    ...poles.map(({ ancre, nom, rang }) => ({ ancre, nom, couleur: couleurDuPole(rang) })),
  ];
  const bornes = BORNES_COLONNES[densiteDe(total) === "dense" ? "dense" : "moyenne"];
  const colonnes = {
    "--telephone": colonnesPleines(total, bornes.telephone),
    "--tablette": colonnesPleines(total, bornes.tablette),
    "--ordinateur": colonnesPleines(total, bornes.ordinateur),
  } as CSSProperties;
  return (
    <>
      <nav className={styles.visages} style={colonnes} aria-label="Les visages du comité">
        <a href={`#${ID_SOMMAIRE}`} className={styles.passer}>
          Passer les visages
        </a>
        <ul role="list">
          {visages.map(({ fiche: { ancre, nom, photoId }, couleur }, rang) => (
            <li key={ancre} style={{ ...teinte(couleur), "--rang": rang } as CSSProperties}>
              <a href={`#${ancre}`} title={nom} className={styles.visage}>
                <Portrait
                  photoId={photoId}
                  nom={nom}
                  rang={rang}
                  sizes={total > 15 ? "(min-width: 48rem) 8vw, 18vw" : "(min-width: 48rem) 13vw, 23vw"}
                />
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <nav id={ID_SOMMAIRE} className={styles.sommaire} aria-label="Sommaire du comité">
        <ul role="list">
          {sommaire.map(({ ancre, nom, couleur }) => (
            <li key={ancre}>
              {/* Lien natif, comme dans la légende du plan de Daloa. */}
              <a
                href={`#${ancre}`}
                className={`${capsule.capsule} ${capsule[couleur]} ${capsule.s} ${styles.entree}`}
              >
                <span className={capsule.libelle}>{nom}</span>
                <Pastille icone="repere" />
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
