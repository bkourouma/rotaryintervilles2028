import { Texte } from "@/components/ui/Texte";
import { typographier } from "@/components/ui/Texte.typo";
import type { CoordonneeReglement } from "@/content/reglement";
import { LIBELLES_MOYEN_PAIEMENT } from "@/server/validation/constantes";

import styles from "./Paiement.module.css";

/** Où envoyer le règlement : la référence à rappeler, puis un bloc par compte. */
export function Coordonnees({
  reference,
  coordonnees,
}: {
  reference: string;
  coordonnees: readonly CoordonneeReglement[];
}) {
  return (
    <>
      <Texte>
        Référence à rappeler <span className={styles.rappel}>{reference}</span>
      </Texte>
      <ul role="list" className={styles.comptes}>
        {coordonnees.map(({ moyen, intitule, identifiant, beneficiaire }) => {
          const libelle = LIBELLES_MOYEN_PAIEMENT[moyen];
          return (
            <li key={`${moyen} ${identifiant}`} className={styles.compte}>
              <p>
                {typographier(intitule)}
                {intitule === libelle ? null : (
                  <span className={styles.terme}>{typographier(libelle)}</span>
                )}
              </p>
              <p className={styles.identifiant}>{identifiant}</p>
              <p className={styles.terme}>{typographier(`Bénéficiaire : ${beneficiaire}`)}</p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
