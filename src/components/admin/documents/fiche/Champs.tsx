// Petits éléments partagés par les écrans Dépôt, Fiche et Corbeille.
import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";

import styles from "./Fiche.module.css";

/** Lien de téléchargement : un vrai `<a>`, pour qu’aucun préchargement ne journalise. */
export function Telecharger({
  url,
  libelle,
  precision,
  couleur = "lilas",
}: {
  url: string;
  libelle: string;
  precision: string;
  couleur?: "lilas" | "terre";
}) {
  return (
    <a
      href={url}
      download
      className={[
        capsule.capsule,
        capsule[couleur],
        capsule.s,
        styles.bouton,
      ].join(" ")}
    >
      <span className={capsule.libelle}>
        {libelle}
        <span className="lecteur-seul"> {precision}</span>
      </span>
      <Pastille icone="fleche" />
    </a>
  );
}

export function Case({
  nom,
  valeur,
  libelle,
  coche = false,
  requis = false,
}: {
  nom: string;
  valeur?: string;
  libelle: string;
  coche?: boolean;
  requis?: boolean;
}) {
  return (
    <label className={styles.case}>
      <input
        type="checkbox"
        name={nom}
        value={valeur}
        defaultChecked={coche}
        required={requis}
      />
      <span>{libelle}</span>
    </label>
  );
}
