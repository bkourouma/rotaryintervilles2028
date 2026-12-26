import { ListeFaits } from "@/components/ui/ListeFaits";
import { Titre } from "@/components/ui/Titre";
import type { FicheProfil } from "@/server/profils/lectures";

import { Portrait } from "../commun/Portrait";
import { nomAffiche } from "../edition/affichage";
import { aUnProfil } from "../gestion/affichage";
import { commissionsEnClair, coordonnees, faitsRotary } from "./affichage";
import styles from "./Annuaire.module.css";
import { Contacts } from "./Contacts";

export function FicheMembre({ fiche }: { fiche: FicheProfil }) {
  const nom = nomAffiche(fiche);
  const liste = coordonnees(fiche);
  const commissions = commissionsEnClair(fiche.commissions);
  const rotary = faitsRotary(fiche);
  return (
    <div className={styles.fiche}>
      <Portrait photoId={fiche.photoId} nom={nom} largeur={200} />
      <div className={styles.rubriques}>
        {aUnProfil(fiche) ? null : <p>Profil pas encore rempli.</p>}
        <section aria-labelledby="titre-coordonnees" className={styles.rubrique}>
          <Titre niveau={2} taille="s" id="titre-coordonnees">
            Coordonnées
          </Titre>
          {liste.length > 0 ? (
            <>
              <ListeFaits faits={liste.map(({ terme, valeur }) => ({ terme, fait: valeur }))} />
              <Contacts liste={liste} nom={nom} />
            </>
          ) : (
            <p>Aucune coordonnée renseignée.</p>
          )}
        </section>
        {fiche.fonctionComite || commissions.length > 0 ? (
          <section aria-labelledby="titre-comite" className={styles.rubrique}>
            <Titre niveau={2} taille="s" id="titre-comite">
              Au comité
            </Titre>
            {fiche.fonctionComite ? <p>{fiche.fonctionComite}</p> : null}
            {commissions.length > 0 ? (
              <ul className={styles.commissions}>
                {commissions.map((commission) => (
                  <li key={commission}>{commission}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}
        {rotary.length > 0 ? (
          <section aria-labelledby="titre-rotary" className={styles.rubrique}>
            <Titre niveau={2} taille="s" id="titre-rotary">
              Au Rotary
            </Titre>
            <ListeFaits faits={rotary} />
          </section>
        ) : null}
        {fiche.biographie ? (
          <section aria-labelledby="titre-biographie" className={styles.rubrique}>
            <Titre niveau={2} taille="s" id="titre-biographie">
              Biographie
            </Titre>
            <p className={styles.biographie}>{fiche.biographie}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
