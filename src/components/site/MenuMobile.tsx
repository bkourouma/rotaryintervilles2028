"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { Rivage } from "@/components/ui/Rivage";
import type { Lien } from "@/content/navigation";

import { LienMenu } from "./LienMenu";
import { ID_NAVIGATION } from "./MenuMobile.ancre";
import styles from "./MenuMobile.module.css";

interface PropsMenuMobile {
  liens: readonly Lien[];
}

const sansAbonnement = () => () => {};

/**
 * Menu du téléphone : une boîte de dialogue native (Échap, focus gardé, retour au bouton).
 * Le serveur rend un lien vers la navigation du pied de page, que le bouton remplace.
 */
export function MenuMobile({ liens }: PropsMenuMobile) {
  const menu = useRef<HTMLDialogElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const interactif = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

  // La navigation complète remplace le menu à cette largeur : il ne reste pas ouvert, invisible.
  useEffect(() => {
    const large = window.matchMedia("(min-width: 80rem)");
    const accorder = () => {
      if (large.matches) menu.current?.close();
    };
    large.addEventListener("change", accorder);
    return () => large.removeEventListener("change", accorder);
  }, []);

  const ouvrir = () => {
    menu.current?.showModal();
    setOuvert(true);
  };
  const fermer = () => menu.current?.close();

  return (
    <>
      {interactif ? (
        <Capsule
          className={styles.ouvrir}
          couleur="bleu"
          icone="point"
          aria-haspopup="dialog"
          aria-expanded={ouvert}
          onClick={ouvrir}
        >
          Menu
        </Capsule>
      ) : (
        <Capsule
          className={styles.ouvrir}
          couleur="bleu"
          icone="point"
          href={`#${ID_NAVIGATION}`}
        >
          Menu
        </Capsule>
      )}
      <dialog
        ref={menu}
        className={styles.menu}
        aria-label="Menu"
        onClose={() => setOuvert(false)}
        onClick={(evenement) => {
          if (evenement.target === evenement.currentTarget) fermer();
        }}
      >
        <div className={styles.terre}>
          <Capsule className={styles.fermer} couleur="lilas" icone="croix" onClick={fermer}>
            Fermer
          </Capsule>
          <nav aria-label="Menu principal">
            <ul role="list" className={styles.liens}>
              {liens.map((lien) => (
                <li key={lien.href}>
                  <LienMenu href={lien.href} onClick={fermer}>
                    {lien.libelle}
                  </LienMenu>
                </li>
              ))}
            </ul>
          </nav>
          <div className={styles.actions}>
            <Capsule href="/inscription" couleur="corail" onClick={fermer}>
              S’inscrire
            </Capsule>
            <Capsule href="/inscription/club" couleur="lilas" icone="point" onClick={fermer}>
              Inscrire mon club
            </Capsule>
          </div>
        </div>
        <Rivage forme="menu" couleur="jaune" etire className={styles.rivage} />
      </dialog>
    </>
  );
}
