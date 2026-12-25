import type { ReactNode } from "react";

import { Etiquette } from "@/components/ui/Etiquette";
import { Lobe } from "@/components/ui/Lobe";
import { Rivage } from "@/components/ui/Rivage";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import {
  programme,
  salleDePleniere,
  type CodeJour,
  type Etape,
  type JourProgramme,
} from "@/content/programme";

import { CamionPodium, Car, Grillades, Lune, Tambour, Trophee } from "./Dessins";
import { Repere } from "./Repere";
import styles from "./Jours.module.css";

const parCode = Object.fromEntries(programme.map((jour) => [jour.code, jour])) as Record<
  CodeJour,
  JourProgramme
>;

function Activite({ etape, children }: { etape: Etape; children?: ReactNode }) {
  return (
    <>
      <Titre niveau={3} taille="m">
        {etape.titre}
      </Titre>
      {etape.moment ? <Etiquette couleur="bleu">{etape.moment}</Etiquette> : null}
      {etape.detail ? <Texte taille="l">{etape.detail}</Texte> : null}
      {etape.lieu ? <Repere>{etape.lieu}</Repere> : null}
      {children}
    </>
  );
}

function Activites({ etapes }: { etapes: Etape[] }) {
  return (
    <ul role="list" className={styles.activites}>
      {etapes.map((etape) => (
        <li key={etape.titre} className={styles.activite}>
          <Activite etape={etape} />
        </li>
      ))}
    </ul>
  );
}

/** La nuit tombe sur le plan : une presqu’île d’encre pour chaque soirée. */
function Soiree({ jour, cote, dessin }: { jour: JourProgramme; cote: "gauche" | "droite"; dessin: ReactNode }) {
  if (!jour.soiree) return null;
  return (
    <Lobe as="div" forme={cote} className={`${styles.nuit} ${styles[cote]}`}>
      <Lune className={styles.lune} />
      {jour.soiree.etapes.map((etape) => (
        <div key={etape.titre} className={styles.activite}>
          <Activite etape={{ ...etape, moment: "En soirée" }} />
        </div>
      ))}
      <div className={styles.dessinNuit}>{dessin}</div>
    </Lobe>
  );
}

/** Mercredi, jeudi et vendredi : une terre entière par jour, le nom reste en vue. */
function JourPlein({
  code,
  couleur,
  rive,
  dessin,
  soiree,
}: {
  code: CodeJour;
  couleur: "jaune" | "terre" | "lilas";
  rive: "A" | "B" | "C";
  dessin?: ReactNode;
  soiree?: ReactNode;
}) {
  const jour = parCode[code];
  return (
    <Lobe
      id={code}
      couleur={couleur}
      rive={rive}
      className={styles.jour}
      aria-labelledby={`titre-${code}`}
    >
      <div className={styles.journee}>
        {/* La course du nom collant s’arrête avec cette rangée. */}
        <div className={styles.lecture}>
          <Titre niveau={2} taille="xl" id={`titre-${code}`} className={styles.nom}>
            {jour.jour}
          </Titre>
          <Activites etapes={jour.journee.etapes} />
        </div>
        {dessin}
      </div>
      {soiree}
    </Lobe>
  );
}

export function Jours() {
  const { samedi, dimanche } = parCode;
  const [matin, apresMidi] = samedi.journee.etapes;

  return (
    <>
      <JourPlein
        code="mercredi"
        couleur="jaune"
        rive="A"
        dessin={<CamionPodium className={styles.camion} />}
      />
      <JourPlein
        code="jeudi"
        couleur="terre"
        rive="B"
        soiree={
          <Soiree jour={parCode.jeudi} cote="droite" dessin={<Tambour className={styles.tambour} />} />
        }
      />
      <JourPlein
        code="vendredi"
        couleur="lilas"
        rive="C"
        soiree={
          <Soiree jour={parCode.vendredi} cote="gauche" dessin={<Trophee className={styles.trophee} />} />
        }
      />

      <Lobe
        id="samedi"
        couleur="eau"
        rive="A"
        riveMiroir
        className={`${styles.jour} ${styles.samedi}`}
        aria-labelledby="titre-samedi"
      >
        <div className={styles.cap}>
          <Rivage forme="presquileB" couleur="corail" etire className={styles.court} />
          <Rivage forme="presquileLongueB" couleur="corail" etire className={styles.long} />
          <Titre niveau={2} taille="xl" id="titre-samedi">
            {samedi.jour}
          </Titre>
        </div>
        <div className={`${styles.activite} ${styles.matin}`}>
          <Activite etape={matin}>
            <Etiquette couleur="corail" className={styles.aConfirmer}>
              {salleDePleniere.valeur ?? salleDePleniere.libelle}
            </Etiquette>
          </Activite>
        </div>
        <Lobe as="div" forme="droite" couleur="jaune" className={styles.plage}>
          <div className={styles.activite}>
            <Activite etape={apresMidi} />
          </div>
          <Grillades className={styles.grillades} />
        </Lobe>
      </Lobe>

      <section id="dimanche" className={styles.dimanche} aria-labelledby="titre-dimanche">
        <div className={`${styles.cap} ${styles.capDroit}`}>
          <Rivage forme="presquileA" couleur="bleu" miroir etire className={styles.court} />
          <Rivage forme="presquileLongueA" couleur="bleu" miroir etire className={styles.long} />
          <Titre niveau={2} taille="xl" id="titre-dimanche">
            {dimanche.jour}
          </Titre>
        </div>
        <div className={styles.depart}>
          {dimanche.journee.etapes.map((etape) => (
            <div key={etape.titre} className={styles.activite}>
              <Activite etape={etape} />
            </div>
          ))}
          <Car className={styles.car} />
        </div>
      </section>
    </>
  );
}

