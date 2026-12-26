import { Antilope } from "@/components/site/Illustrations";
import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { contacts, evenement } from "@/content/evenement";

import { FormulaireContact } from "./FormulaireContact";
import styles from "./PageContact.module.css";

const COORDONNEES = [
  { terme: "Téléphone", renseignement: contacts.telephone },
  { terme: "E-mail", renseignement: contacts.email },
  { terme: "Réseaux sociaux", renseignement: contacts.reseauxSociaux },
];

export function PageContact() {
  return (
    <>
      <div className={styles.haut}>
        <div className={styles.titre}>
          <Titre niveau={1} taille="xl">
            Contact
          </Titre>
          <Texte taille="l">Écrivez au comité d’organisation des Intervilles de Daloa.</Texte>
        </div>

        <section id="ecrire" className={styles.ecrire} aria-labelledby="titre-ecrire">
          <h2 id="titre-ecrire" className="lecteur-seul">
            Votre message
          </h2>
          <FormulaireContact />
        </section>

        <Lobe as="nav" forme="ile" couleur="jaune" className={styles.raccourcis} aria-labelledby="titre-raccourcis">
          <Titre niveau={2} taille="s" id="titre-raccourcis">
            Vous venez pour autre chose ?
          </Titre>
          <Capsule href="/inscription" couleur="eau">
            S’inscrire
          </Capsule>
          <Capsule href="/partenaires" couleur="eau">
            Partenariat
          </Capsule>
          <Capsule href="/programme" couleur="eau">
            Programme
          </Capsule>
        </Lobe>
      </div>

      <Lobe rive="C" className={styles.coordonnees} aria-labelledby="titre-coordonnees">
        <Titre niveau={2} id="titre-coordonnees">
          Nos coordonnées
        </Titre>
        {/* Un poteau indicateur : une flèche par moyen de nous joindre. */}
        <dl className={styles.poteau}>
          {COORDONNEES.map(({ terme, renseignement }) => (
            <div key={terme} className={styles.fleche}>
              <dt>{terme}</dt>
              <dd>{renseignement.valeur ?? renseignement.libelle}</dd>
            </div>
          ))}
        </dl>
        <Antilope className={styles.antilope} />
      </Lobe>

      <Lobe couleur="eau" rive="B" className={styles.fin} aria-labelledby="titre-accueil">
        <Titre niveau={2} taille="m" id="titre-accueil">
          {evenement.accueil}
        </Titre>
        <Texte>{`${evenement.periode}. ${evenement.duree}.`}</Texte>
      </Lobe>
    </>
  );
}
