import { Logos } from "@/components/pages/partenaires/Logos";
import { intitule } from "@/components/pages/partenaires/NosPartenaires";
import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { argumentsPartenariat } from "@/content/partenariat";
import type { GroupeSponsors, SponsorPublic } from "@/server/sponsors/public";

import styles from "./Partenaires.module.css";

/**
 * Assemble des points courts en une phrase : « A, b et c. » Si l’avant-dernier point contient
 * déjà « et », la liste se termine par une virgule, pour ne pas enchaîner « a et b et c ».
 */
function enPhrase(points: readonly string[]): string {
  const suite = points.map((point, rang) =>
    // Les noms propres (Village, Grande Caravane…) n’ouvrent que le premier point.
    rang === 0 ? point : point.charAt(0).toLowerCase() + point.slice(1),
  );
  const dernier = suite.pop();
  if (suite.length === 0) return `${dernier}.`;
  const liaison = suite[suite.length - 1].includes(" et ") ? ", " : " et ";
  return `${suite.join(", ")}${liaison}${dernier}.`;
}

/** Les chiffres (délégués, clubs, jours) ont leur propre section, juste après. */
const estUnChiffre = (point: string) => /^\d/.test(point);

/** Au-delà, l’accueil renvoie à la page « Partenaires », qui montre tout. */
const PLAFOND = 12;

/** Les premiers sponsors dans l’ordre du contrat, sans les groupes restés vides. */
function premiers(groupes: GroupeSponsors<SponsorPublic>[]): GroupeSponsors<SponsorPublic>[] {
  let reste = PLAFOND;
  return groupes.flatMap(({ format, sponsors }) => {
    const montres = sponsors.slice(0, reste);
    reste -= montres.length;
    return montres.length > 0 ? [{ format, sponsors: montres }] : [];
  });
}

/** Avec des sponsors : leurs logos nommés, à la suite, format par format, puis les liens. */
function AvecLogos({ groupes }: { groupes: GroupeSponsors<SponsorPublic>[] }) {
  const total = groupes.reduce((somme, { sponsors }) => somme + sponsors.length, 0);
  return (
    <Lobe couleur="jaune" rive="C" className={styles.avecLogos} aria-labelledby="titre-partenaires">
      <Titre niveau={2} id="titre-partenaires">
        Nos partenaires
      </Titre>
      <div className={styles.vignettes}>
        {premiers(groupes).map(({ format, sponsors }) => {
          // « Seul » se juge sur tous les groupes, pas sur ceux que le plafond laisse voir.
          const nom = intitule(format, groupes.length === 1);
          const code = format?.code ?? "sans-format";
          const id = nom ? `format-accueil-${code}` : undefined;
          return (
            <div key={code} className={styles.groupe}>
              <Logos
                sponsors={sponsors}
                ampleur="compacte"
                nommePar={id}
                entete={
                  nom ? (
                    <h3 id={id} className={styles.etiquette}>
                      {espacer(nom)}
                    </h3>
                  ) : null
                }
              />
            </div>
          );
        })}
      </div>
      <div className={styles.appel}>
        <Texte>Associez votre organisation aux Intervilles Rotary de Daloa, en février 2028.</Texte>
        <div className={styles.liens}>
          <Capsule href="/partenaires" couleur="lilas">
            {total > PLAFOND ? `Voir tous les partenaires (${total})` : "Voir tous les partenaires"}
          </Capsule>
          <Capsule href="/partenaires#demande" couleur="eau">
            Devenir partenaire
          </Capsule>
        </div>
      </div>
    </Lobe>
  );
}

export function Partenaires({ groupes = [] }: { groupes?: GroupeSponsors<SponsorPublic>[] }) {
  if (groupes.length > 0) return <AvecLogos groupes={groupes} />;
  return (
    <Lobe couleur="jaune" rive="C" className={styles.partenaires} aria-labelledby="titre-partenaires">
      <Titre niveau={2} id="titre-partenaires">
        Devenir partenaire
      </Titre>
      <ul role="list" className={styles.arguments}>
        {argumentsPartenariat.map((argument) => (
          <li key={argument.titre} className={styles.argument}>
            <Titre niveau={3} taille="m">
              {argument.titre}
            </Titre>
            <Texte>{enPhrase(argument.points.filter((point) => !estUnChiffre(point)))}</Texte>
          </li>
        ))}
      </ul>
      <Capsule href="/partenaires" couleur="lilas" taille="l" className={styles.suite}>
        Voir les formats
      </Capsule>
    </Lobe>
  );
}
