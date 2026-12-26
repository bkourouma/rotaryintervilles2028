import Link from "next/link";

import { Titre } from "@/components/ui/Titre";
import type { FicheProfil } from "@/server/profils/lectures";

import { CHEMINS_PROFILS } from "../commun/chemins";
import { Portrait } from "../commun/Portrait";
import { nomAffiche } from "../edition/affichage";
import { aUnProfil } from "../gestion/affichage";
import { commissionsEnClair, coordonnees } from "./affichage";
import styles from "./Annuaire.module.css";
import { Contacts } from "./Contacts";

export function CarteMembre({ fiche }: { fiche: FicheProfil }) {
  const nom = nomAffiche(fiche);
  const liste = coordonnees(fiche);
  const commissions = commissionsEnClair(fiche.commissions);
  return (
    <li className={styles.carte}>
      <div className={styles.identite}>
        <Portrait photoId={fiche.photoId} nom={nom} largeur={72} />
        <div className={styles.texte}>
          <Titre niveau={2} taille="s">
            <Link className={styles.nom} href={CHEMINS_PROFILS.fiche(fiche.compteId)}>
              {nom}
            </Link>
          </Titre>
          {fiche.fonctionComite ? <p>{fiche.fonctionComite}</p> : null}
          {fiche.clubRotary ? <p>{fiche.clubRotary}</p> : null}
          {commissions.length > 0 ? <p>{commissions.join(", ")}</p> : null}
          {aUnProfil(fiche) ? null : <p>Profil pas encore rempli.</p>}
        </div>
      </div>
      {liste.length > 0 ? (
        <>
          <dl className={styles.coordonnees}>
            {liste.map(({ moyen, terme, valeur }) => (
              <div key={moyen}>
                <dt>{`${terme}\u00A0:`}</dt> <dd>{valeur}</dd>
              </div>
            ))}
          </dl>
          <Contacts liste={liste} nom={nom} />
        </>
      ) : (
        <p>Aucune coordonnée renseignée.</p>
      )}
    </li>
  );
}
