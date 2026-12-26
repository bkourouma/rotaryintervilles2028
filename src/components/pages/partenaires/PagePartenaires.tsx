import type { ReactNode } from "react";

import { ArbreOmbrage, Cabosse, Reins } from "@/components/site/Illustrations";
import { Capsule } from "@/components/ui/Capsule";
import { Lobe, type CouleurLobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import {
  argumentsPartenariat,
  formatsPartenariat,
  mentionSurDemande,
  type CodeFormatPartenariat,
} from "@/content/partenariat";
import type { GroupeSponsors, SponsorPublic } from "@/server/sponsors/public";

import { lienFormat } from "./format";
import { FormulairePartenariat } from "./FormulairePartenariat";
import { Stand, TableHonneur } from "./Illustrations";
import { NosPartenaires } from "./NosPartenaires";
import styles from "./PagePartenaires.module.css";

const [audience, visibilite, impact, transparence] = argumentsPartenariat;

/** Les trois rendez-vous de la visibilité ; les autres points de la liste suivent en phrase. */
const RENDEZ_VOUS = [
  { nom: "Grande Caravane", quand: "Mercredi, en ville" },
  { nom: "Dîner Gala", quand: "Vendredi soir" },
  { nom: "Village des Intervilles", quand: "Élèves, étudiants et habitants associés" },
];

const DECOR: Record<
  Exclude<CodeFormatPartenariat, "AUTRE">,
  { forme: "gauche" | "droite"; couleur: CouleurLobe; dessin: ReactNode }
> = {
  PARTENARIAT_EVENEMENT: {
    forme: "gauche",
    couleur: "lilas",
    dessin: <Cabosse className={styles.dessin} />,
  },
  TABLE_HONNEUR: {
    forme: "droite",
    couleur: "jaune",
    dessin: <TableHonneur className={styles.dessin} />,
  },
  STAND_VILLAGE: {
    forme: "gauche",
    couleur: "terre",
    dessin: <Stand className={styles.dessin} />,
  },
  SOUTIEN_ACTION_INTERET_PUBLIC: {
    forme: "droite",
    couleur: "jaune",
    dessin: <ArbreOmbrage className={styles.dessin} />,
  },
};

/** Une phrase dont les nombres sont posés sur une pastille crème. */
function Chiffree({ children }: { children: string }) {
  return espacer(children)
    .split(/(\d+)/)
    .map((morceau, rang) =>
      rang % 2 ? (
        <span key={rang} className={styles.nombre}>
          {morceau}
        </span>
      ) : (
        morceau
      ),
    );
}

export function PagePartenaires({
  format,
  groupes = [],
}: {
  format?: CodeFormatPartenariat;
  /** Sponsors publics ; sans eux, la page ne montre aucune section vide. */
  groupes?: GroupeSponsors<SponsorPublic>[];
}) {
  const avecSponsors = groupes.length > 0;
  return (
    <>
      <div className={`${styles.ouverture} ${avecSponsors ? styles.suivie : ""}`.trim()}>
        <Titre niveau={1} taille="xl">
          Devenir partenaire
        </Titre>
        <Texte taille="l">
          Associez votre organisation aux Intervilles Rotary de Daloa, en février 2028.
        </Texte>
        <div className={styles.commandes}>
          <Capsule href="#demande" taille="l">
            Faire une demande
          </Capsule>
          <Capsule href="#formats" couleur="lilas">
            Voir les formats
          </Capsule>
        </div>
        <Cabosse className={styles.embleme} />
      </div>

      {avecSponsors ? <NosPartenaires groupes={groupes} /> : null}

      <Lobe rive="A" className={styles.pourquoi} aria-labelledby="titre-pourquoi">
        <Titre niveau={2} id="titre-pourquoi">
          Pourquoi s’associer
        </Titre>

        <div className={styles.audience}>
          <h3 className="lecteur-seul">{audience.titre}</h3>
          <p className={styles.phrase}>
            <Chiffree>
              400 délégués attendus, 49 clubs Rotary de Côte d’Ivoire et des décideurs de tout le
              pays, réunis 5 jours.
            </Chiffree>
          </p>
        </div>

        <div className={styles.visibilite}>
          <Titre niveau={3} taille="m">
            {visibilite.titre}
          </Titre>
          <ol role="list" className={styles.parcours}>
            {RENDEZ_VOUS.map(({ nom, quand }) => (
              <li key={nom}>
                <span className={styles.lieu}>{nom}</span>
                <span className={styles.quand}>{quand}</span>
              </li>
            ))}
          </ol>
          <Texte>
            Et aussi : signalétique, médias nationaux et locaux, couverture photo et vidéo, live
            sur les réseaux sociaux.
          </Texte>
        </div>

        <Lobe as="div" forme="ile" couleur="eau" className={styles.impact}>
          <Titre niveau={3} taille="m">
            {impact.titre}
          </Titre>
          <Texte>Dépistage des maladies rénales, agroforesterie et jeunesse.</Texte>
          <Reins className={styles.reins} />
        </Lobe>

        <div className={styles.transparence}>
          <Titre niveau={3} taille="m">
            {transparence.titre}
          </Titre>
          <Texte>{transparence.detail}</Texte>
        </div>
      </Lobe>

      <Lobe
        couleur="eau"
        rive="C"
        id="formats"
        className={styles.formats}
        aria-labelledby="titre-formats"
      >
        <div className={styles.entete}>
          <Titre niveau={2} id="titre-formats">
            Les formats
          </Titre>
          <Texte taille="l">{mentionSurDemande}</Texte>
        </div>

        {formatsPartenariat.map(({ code, libelle, presentation }) => {
          if (code === "AUTRE") {
            return (
              <div key={code} className={styles.entete}>
                <Texte taille="l">{presentation}</Texte>
                <Capsule href={lienFormat(code)} couleur="lilas" className={styles.choisir}>
                  Proposer une idée
                </Capsule>
              </div>
            );
          }
          const { forme, couleur, dessin } = DECOR[code];
          return (
            <Lobe
              key={code}
              as="article"
              forme={forme}
              couleur={couleur}
              className={styles.format}
            >
              {dessin}
              <div className={styles.texte}>
                <Titre niveau={3} taille="m">
                  {libelle}
                </Titre>
                <Texte>{presentation}</Texte>
                <Capsule
                  href={lienFormat(code)}
                  couleur="eau"
                  className={styles.choisir}
                  aria-label={espacer(`Choisir : ${libelle}`)}
                >
                  Choisir
                </Capsule>
              </div>
            </Lobe>
          );
        })}
      </Lobe>

      <Lobe
        couleur="lilas"
        rive="B"
        riveMiroir
        id="demande"
        className={styles.demande}
        aria-labelledby="titre-demande"
      >
        <div className={styles.entete}>
          <Titre niveau={2} id="titre-demande">
            Votre demande
          </Titre>
          <Texte taille="l">Présentez-vous et dites-nous ce que vous souhaitez.</Texte>
        </div>
        <FormulairePartenariat format={format} />
      </Lobe>

      <Lobe couleur="eau" rive="A" className={styles.fin} aria-labelledby="titre-question">
        <Titre niveau={2} taille="m" id="titre-question">
          Une question avant de vous lancer ?
        </Titre>
        <Capsule href="/contact" className={styles.choisir}>
          Nous écrire
        </Capsule>
      </Lobe>
    </>
  );
}
