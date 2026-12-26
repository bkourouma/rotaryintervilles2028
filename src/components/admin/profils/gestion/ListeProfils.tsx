import { Marque } from "@/components/admin/Statut";
import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import type { FicheProfil } from "@/server/profils/lectures";

import { CHEMINS_PROFILS } from "../commun/chemins";
import { Portrait } from "../commun/Portrait";
import {
  APPARENCES_ETAT,
  completude,
  enPhrase,
  etatPublication,
  nomAffiche,
} from "../edition/affichage";
import styles from "./Gestion.module.css";

function Ligne({ fiche }: { fiche: FicheProfil }) {
  const nom = nomAffiche(fiche);
  const etat = APPARENCES_ETAT[etatPublication(fiche)];
  const { manques } = completude(fiche.manques);
  return (
    <li className={styles.ligne}>
      <Portrait photoId={fiche.photoId} nom={nom} largeur={64} />
      <div className={styles.texte}>
        <p className={styles.nom}>{nom}</p>
        <Marque ton={etat.ton} signe={etat.signe}>
          {etat.libelle}
        </Marque>
        {manques.length > 0 ? <p>{espacer(`Il manque : ${enPhrase(manques)}.`)}</p> : null}
        {fiche.ordreAffichage !== null ? (
          <p>{espacer(`Ordre d’affichage : ${fiche.ordreAffichage}`)}</p>
        ) : null}
      </div>
      <Capsule href={CHEMINS_PROFILS.corriger(fiche.compteId)} couleur="lilas" taille="s">
        Corriger
        <span className="lecteur-seul">{` le profil de ${nom}`}</span>
      </Capsule>
    </li>
  );
}

export function ListeProfils({
  ancre,
  titre,
  vide,
  profils,
}: {
  ancre: string;
  titre: string;
  vide: string;
  profils: readonly FicheProfil[];
}) {
  return (
    <section aria-labelledby={ancre} className={styles.partie}>
      <Titre niveau={2} taille="s" id={ancre}>
        {`${titre} (${profils.length})`}
      </Titre>
      {profils.length === 0 ? (
        <p>{vide}</p>
      ) : (
        <ul role="list" className={styles.liste}>
          {profils.map((fiche) => (
            <Ligne key={fiche.compteId} fiche={fiche} />
          ))}
        </ul>
      )}
    </section>
  );
}
