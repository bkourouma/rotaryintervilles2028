import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { collectes, rubriquesConfidentialite } from "@/content/legal";

import styles from "./Legal.module.css";
import { Rubriques } from "./Rubriques";

export function Confidentialite() {
  return (
    <>
      <header className={styles.tete}>
        <Titre niveau={1}>Confidentialité</Titre>
        <Texte taille="l">
          Ce que le site enregistre quand vous écrivez au comité ou vous inscrivez, et pourquoi.
        </Texte>
        <nav aria-label="Dans cette page" className={styles.actions}>
          <Capsule href="#donnees" couleur="jaune" taille="s">
            Les données
          </Capsule>
          <Capsule href="#paiement" couleur="lilas" taille="s">
            Le paiement
          </Capsule>
          <Capsule href="#droits" couleur="terre" taille="s">
            Vos droits
          </Capsule>
        </nav>
      </header>

      <Lobe rive="C" className={styles.collecte} id="donnees" aria-labelledby="titre-donnees">
        <Titre niveau={2} id="titre-donnees" className={styles.large}>
          Les données enregistrées
        </Titre>
        {collectes.map((collecte) => (
          <section key={collecte.id} className={styles.formulaire}>
            <Titre niveau={3}>{collecte.titre}</Titre>
            <Texte serre>{collecte.usage}</Texte>
            <ul role="list" className={styles.donnees}>
              {collecte.donnees.map((donnee) => (
                <li key={donnee}>
                  <Texte as="span" taille="s" serre>
                    {donnee}
                  </Texte>
                </li>
              ))}
              {collecte.facultatif.map((donnee) => (
                <li key={donnee}>
                  <Texte as="span" taille="s" serre>{`${donnee} (facultatif)`}</Texte>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Lobe>

      <Lobe couleur="eau" rive="B" riveMiroir className={styles.lecture} aria-label="Usage des données">
        <Rubriques rubriques={rubriquesConfidentialite} />
        <div className={styles.actions}>
          <Capsule href="/contact">Écrire au comité</Capsule>
          <Capsule href="/mentions-legales" couleur="lilas">
            Mentions légales
          </Capsule>
        </div>
      </Lobe>
    </>
  );
}
