import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { ID_CONTENU, LienEvitement } from "@/components/site/LienEvitement";
import { Capsule } from "@/components/ui/Capsule";

import styles from "./CoqueParcours.module.css";

/** Coque légère du parcours : identité et retour à l’accueil, sans menu ni pied de page. */
export function CoqueParcours({ children }: { children: ReactNode }) {
  return (
    <>
      <LienEvitement />
      <header className={styles.entete}>
        <Link href="/" className={styles.cartouche}>
          <Image
            src="/brand/cartouche-rotary-intervilles.webp"
            alt="Rotary, Clubs de Côte d’Ivoire · Réunion Intervilles Côte d’Ivoire : accueil"
            width={1200}
            height={178}
            sizes="(min-width: 37.5rem) 19rem, 15.25rem"
            loading="eager"
          />
        </Link>
        <Capsule href="/" couleur="lilas" taille="s" icone="retour" className={styles.retour}>
          Accueil
        </Capsule>
      </header>
      <main id={ID_CONTENU} tabIndex={-1} className={styles.contenu}>
        {children}
      </main>
    </>
  );
}
