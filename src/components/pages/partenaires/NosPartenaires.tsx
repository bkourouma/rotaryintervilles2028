import { Rivage } from "@/components/ui/Rivage";
import { Titre } from "@/components/ui/Titre";
import type { GroupeSponsors, SponsorPublic } from "@/server/sponsors/public";

import { ampleurDe } from "./disposition";
import { Logos } from "./Logos";
import styles from "./NosPartenaires.module.css";

/** Trois couleurs en boucle : deux caps voisins n’ont jamais la même. */
const COULEURS = ["lilas", "jaune", "terre"] as const;

/**
 * Intitulé d’un groupe. `null` : un seul groupe, sans format enregistré, que le titre de la
 * section suffit à nommer.
 */
export function intitule(
  format: GroupeSponsors<SponsorPublic>["format"],
  seul: boolean,
): string | null {
  if (!format) return seul ? null : "Autres soutiens";
  // Le libellé « Autre » ne fait pas un titre à lui seul.
  return format.code === "AUTRE" ? "Autre partenariat" : format.libelle;
}

/** Les sponsors confirmés, un cap par format et ses logos sur l’eau. */
export function NosPartenaires({ groupes }: { groupes: GroupeSponsors<SponsorPublic>[] }) {
  const ampleur = ampleurDe(groupes.reduce((total, { sponsors }) => total + sponsors.length, 0));
  return (
    <section className={styles.partenaires} aria-labelledby="titre-nos-partenaires">
      <Titre niveau={2} id="titre-nos-partenaires" className={styles.titre}>
        Nos partenaires
      </Titre>
      {groupes.map(({ format, sponsors }, rang) => {
        const nom = intitule(format, groupes.length === 1);
        const aDroite = rang % 2 === 1;
        return (
          <div key={format?.code ?? "sans-format"} className={styles.groupe}>
            {nom ? (
              <div className={`${styles.cap} ${aDroite ? styles.capDroit : ""}`.trim()}>
                <Rivage
                  forme="grandePresquileLongue"
                  couleur={COULEURS[rang % COULEURS.length]}
                  etire
                  miroir={aDroite}
                  className={styles.trace}
                />
                <Titre niveau={3} taille="m">
                  {nom}
                </Titre>
              </div>
            ) : null}
            <div className={styles.logos}>
              <Logos sponsors={sponsors} ampleur={ampleur} aDroite={aDroite} />
            </div>
          </div>
        );
      })}
    </section>
  );
}
