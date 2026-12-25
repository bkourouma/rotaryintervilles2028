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

import styles from "./Comite.module.css";

const couleurs: CouleurLobe[] = ["terre", "lilas", "jaune", "terre"];

const nombreCommissions = poles.reduce((total, pole) => total + pole.commissions.length, 0);

export function Comite() {
  return (
    <>
      <header className={styles.tete}>
        <Titre niveau={1}>Le comité d’organisation</Titre>
        <Texte taille="l">
          {`Un bureau, ${poles.length} pôles et ${nombreCommissions} commissions préparent les ${evenement.nomCourt}.`}
        </Texte>
        <Texte>{`Les noms des responsables : ${libelleResponsableAVenir}.`}</Texte>
      </header>

      <Lobe couleur="jaune" rive="B" className={styles.bureau} aria-labelledby="titre-bureau">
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

      <Lobe couleur="eau" rive="A" className={styles.poles} aria-labelledby="titre-poles">
        <Titre niveau={2} id="titre-poles" className={styles.titrePoles}>
          {`${poles.length} pôles, ${nombreCommissions} commissions`}
        </Titre>
        {poles.map((pole, rang) => (
          <Lobe
            key={pole.nom}
            as="div"
            forme={rang % 2 === 0 ? "gauche" : "droite"}
            couleur={couleurs[rang % couleurs.length]}
            className={styles.pole}
          >
            <Titre niveau={3} taille="m">
              {pole.nom}
            </Titre>
            <ul role="list" className={styles.commissions}>
              {pole.commissions.map((commission) => (
                <li key={commission.nom}>
                  <Texte as="span" serre>
                    {commission.nom}
                  </Texte>
                </li>
              ))}
            </ul>
          </Lobe>
        ))}
      </Lobe>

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
    </>
  );
}
