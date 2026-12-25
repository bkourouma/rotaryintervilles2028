import type { CSSProperties } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { evenement } from "@/content/evenement";
import {
  autresHotelsPartenaires,
  capaciteVille,
  conseilReservation,
  hotelOfficiel,
  navettes,
  priseEnCharge,
  securiteSante,
} from "@/content/hebergement";
import { lienInscription } from "@/content/navigation";
import { formatFCFA, formatNombre } from "@/lib/format";

import { Car } from "./Car";
import styles from "./Hebergement.module.css";

const {
  tarifChambreMinFcfa: chambreMin,
  tarifChambreMaxFcfa: chambreMax,
  tarifStandingFcfa: standing,
  tarifSuiteMinFcfa: suiteMin,
  tarifSuiteMaxFcfa: suiteMax,
} = hotelOfficiel;

/** Repères de l’échelle des tarifs, du plus bas au plus haut. */
const reperes = [
  { montant: chambreMin, libelle: "Chambres, tarif le plus bas" },
  { montant: standing, libelle: "Standing" },
  { montant: suiteMin, libelle: "Suites, à partir de ce tarif" },
  { montant: suiteMax, libelle: "Suites, jusqu’à ce tarif" },
];

/** Un dessin de point par catégorie, dans l’ordre du contenu. */
const points = [styles.pointHaut, styles.pointMoyen, styles.pointStandard];

export function Hebergement() {
  return (
    <>
      <header className={styles.tete}>
        <Titre niveau={1} taille="xl">
          Où dormir à Daloa
        </Titre>
        <Texte taille="l">
          {`${evenement.periode}. L’hôtel officiel est l’${hotelOfficiel.nom}, chambres de ${formatNombre(chambreMin)} à ${formatFCFA(chambreMax)}, petit-déjeuner inclus.`}
        </Texte>
        <Texte>{priseEnCharge}</Texte>
      </header>

      <Lobe rive="A" className={styles.hotel} aria-labelledby="titre-hotel">
        <div className={styles.fiche}>
          <Titre niveau={2} id="titre-hotel">
            {hotelOfficiel.nom}
          </Titre>
          <Texte taille="l">
            {hotelOfficiel.petitDejeunerInclus
              ? "L’hôtel officiel, petit-déjeuner inclus."
              : "L’hôtel officiel."}
          </Texte>
          <ListeFaits
            className={styles.faits}
            faits={[
              {
                terme: "À l’hôtel",
                fait: hotelOfficiel.usages.map((usage) => (
                  <span key={usage} className={styles.usage}>
                    {usage}
                  </span>
                )),
              },
              {
                terme: "Coordonnées de l’hôtel",
                fait: hotelOfficiel.coordonnees.valeur ?? hotelOfficiel.coordonnees.libelle,
              },
            ]}
          />
        </div>
        <ol role="list" className={styles.echelle} aria-label="Tarifs des chambres">
          {reperes.map(({ montant, libelle }, rang) => {
            const suivant = reperes[rang + 1];
            return (
              <li
                key={libelle}
                className={montant >= suiteMin && suivant ? styles.suites : undefined}
                style={
                  { "--ecart": suivant ? (suivant.montant - montant) / 1000 : 0 } as CSSProperties
                }
              >
                <span className={styles.montant}>{espacer(formatFCFA(montant))}</span>
                <span className={styles.libelle}>{libelle}</span>
              </li>
            );
          })}
        </ol>
      </Lobe>

      <Lobe couleur="eau" rive="B" className={styles.ville} aria-labelledby="titre-ville">
        <Titre niveau={2} id="titre-ville">
          {`${formatNombre(capaciteVille.chambresMin)} à ${formatNombre(capaciteVille.chambresMax)} chambres dans la ville`}
        </Titre>
        <Texte>Chaque point est un établissement de Daloa.</Texte>
        <ul role="list" className={styles.categories}>
          {capaciteVille.categories.map((categorie, rang) => (
            <li key={categorie.libelle}>
              <Texte taille="l" serre>{`${categorie.libelle} : ${categorie.nombre}`}</Texte>
              <span className={styles.semis} aria-hidden="true">
                {Array.from({ length: categorie.nombre }, (_, i) => (
                  <span key={i} className={points[rang]} />
                ))}
              </span>
            </li>
          ))}
        </ul>
        <Texte taille="l" className={styles.attente}>
          {`Autres hôtels partenaires : ${autresHotelsPartenaires.valeur ?? autresHotelsPartenaires.libelle}`}
        </Texte>
      </Lobe>

      <Lobe couleur="jaune" rive="C" className={styles.surPlace} aria-labelledby="titre-cars">
        <div className={styles.trajet}>
          <Titre niveau={2} id="titre-cars">
            Des cars pour vous conduire
          </Titre>
          <Texte taille="l">{navettes}</Texte>
          <div className={styles.route} aria-hidden="true">
            <Car className={styles.car} />
            <ul>
              <li>Hôtels</li>
              <li>Village</li>
              <li>Sites</li>
            </ul>
          </div>
        </div>
        <div className={styles.sante}>
          <Titre niveau={2} taille="m">
            Santé et sécurité
          </Titre>
          <Texte taille="l">{securiteSante}</Texte>
        </div>
      </Lobe>

      <Lobe couleur="eau" rive="A" riveMiroir className={styles.reserver} aria-labelledby="titre-reserver">
        <Titre niveau={2} id="titre-reserver">
          Votre hébergement
        </Titre>
        <Texte taille="l">{conseilReservation}</Texte>
        <div className={styles.actions}>
          <Capsule href={lienInscription.href} couleur="corail" taille="l">
            S’inscrire
          </Capsule>
          <Capsule href="/contact" couleur="lilas" taille="l">
            Poser une question
          </Capsule>
        </div>
      </Lobe>
    </>
  );
}
