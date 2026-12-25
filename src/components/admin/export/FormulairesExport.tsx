import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { espacer } from "@/components/ui/Texte.typo";

import { FICHIERS, ROUTE_TELECHARGEMENT } from "./champs";
import styles from "./FormulairesExport.module.css";

/** Deux formulaires natifs : le navigateur télécharge le fichier, sans JavaScript. */
export function FormulairesExport() {
  return (
    <div className={styles.formulaires}>
      {FICHIERS.map(({ type, titre, contenu, choix, aideClub, commande }) => (
        <form
          key={type}
          method="post"
          action={ROUTE_TELECHARGEMENT}
          className={styles.formulaire}
          aria-labelledby={`export-${type}`}
        >
          <h2 id={`export-${type}`} className={styles.titre}>
            {titre}
          </h2>
          <p>{espacer(contenu)}</p>
          <input type="hidden" name="type" value={type} />
          {choix.map(({ nom, libelle, tous, options }) => (
            <ListeDeroulante
              key={nom}
              label={libelle}
              name={nom}
              invite={tous}
              options={options}
            />
          ))}
          <Champ label="Club" name="club" aide={aideClub} maxLength={100} autoComplete="off" />
          <Capsule type="submit" className={styles.commande}>
            {commande}
            <span className="lecteur-seul">
              {" le fichier\u00A0: "}
              {titre.toLowerCase()}
            </span>
          </Capsule>
        </form>
      ))}
    </div>
  );
}

/** Ce que le fichier contient et ce qu’on en fait. */
export function RappelConfidentialite() {
  return (
    <section className={styles.rappel} aria-labelledby="confidentialite">
      <h2 id="confidentialite" className={styles.titre}>
        Des données personnelles à protéger
      </h2>
      <p>
        {espacer(
          "Ces fichiers contiennent des noms, des e-mails et des téléphones ; celui des participants contient aussi les restrictions alimentaires.",
        )}
      </p>
      <ul>
        <li>Conservez le fichier en lieu sûr.</li>
        <li>Ne le partagez qu’avec les membres qui en ont besoin.</li>
        <li>Supprimez-le après usage.</li>
      </ul>
      <p>Chaque export est inscrit au journal.</p>
    </section>
  );
}
