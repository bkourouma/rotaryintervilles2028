import Image from "next/image";
import Link from "next/link";

import { Capsule } from "@/components/ui/Capsule";
import { lienInscription, menuPrincipal } from "@/content/navigation";

import styles from "./EnTete.module.css";
import { LienMenu } from "./LienMenu";
import { MenuMobile } from "./MenuMobile";

export function EnTete() {
  return (
    <header className={styles.entete}>
      <Link href="/" className={styles.cartouche}>
        <Image
          src="/brand/cartouche-rotary-intervilles.webp"
          alt={"Rotary, Clubs de Côte d’Ivoire · Réunion Intervilles Côte d’Ivoire\u00A0: accueil"}
          width={1200}
          height={178}
          sizes="(min-width: 37.5rem) 19rem, 15.25rem"
          loading="eager"
        />
      </Link>
      <nav aria-label="Navigation principale" className={styles.principal}>
        <ul role="list" className={styles.liens}>
          {menuPrincipal
            .filter((lien) => lien.href !== "/")
            .map((lien) => (
              <li key={lien.href}>
                <LienMenu href={lien.href}>{lien.libelle}</LienMenu>
              </li>
            ))}
        </ul>
        <Capsule href={lienInscription.href} couleur="corail" taille="s">
          {lienInscription.libelle}
        </Capsule>
      </nav>
      <MenuMobile liens={menuPrincipal} />
    </header>
  );
}
