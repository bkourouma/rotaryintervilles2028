import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { capaciteVille, navettes, priseEnCharge, securiteSante } from "@/content/hebergement";

import { Maison } from "./Dessins";
import styles from "./Venir.module.css";

const nombre = new Intl.NumberFormat("fr-FR");
const teintes = [styles.haut, styles.moyen, styles.standard];

export function Venir() {
  const { chambresMin, chambresMax, categories } = capaciteVille;
  return (
    <Lobe couleur="eau" rive="C" className={styles.venir} aria-labelledby="titre-venir">
      <Titre niveau={2} taille="xl" id="titre-venir">
        Venir à Daloa
      </Titre>

      <div className={styles.dormir}>
        <Titre niveau={3} taille="m">
          {`${nombre.format(chambresMin)} à ${nombre.format(chambresMax)} chambres dans la ville`}
        </Titre>
        <Texte taille="l">{priseEnCharge}</Texte>
        <Capsule href="/hebergement">Choisir où dormir</Capsule>
      </div>

      {/* La ville en maisons : une par établissement. */}
      <ul role="list" className={styles.ville}>
        {categories.map(({ libelle, nombre: total }, rang) => (
          <li key={libelle} className={teintes[rang % teintes.length]}>
            <Texte taille="l" serre>{`${total} ${libelle.toLowerCase()}`}</Texte>
            <div className={styles.maisons} aria-hidden="true">
              {Array.from({ length: total }, (_, maison) => (
                <Maison key={maison} className={styles.maison} />
              ))}
            </div>
          </li>
        ))}
      </ul>

      <ListeFaits
        className={styles.surPlace}
        faits={[
          { terme: "Navettes", fait: navettes },
          { terme: "Santé et sécurité", fait: securiteSante },
        ]}
      />

      <div className={styles.suite}>
        <Capsule href="/inscription" couleur="corail" taille="l">
          S’inscrire
        </Capsule>
        <Capsule href="/contact" couleur="lilas">
          Poser une question
        </Capsule>
      </div>
    </Lobe>
  );
}
