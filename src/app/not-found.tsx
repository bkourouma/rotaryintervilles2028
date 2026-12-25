import type { Metadata } from "next";

import { Coque } from "@/components/site/Coque";
import { Antilope } from "@/components/site/Illustrations";
import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";

import styles from "@/components/site/PageIntrouvable.module.css";

export const metadata: Metadata = { title: "Page introuvable · Daloa 2028" };

export default function NotFound() {
  return (
    <Coque>
      <Lobe forme="gauche" couleur="jaune" className={styles.perdu}>
        <Titre niveau={1}>Page introuvable</Titre>
        <Texte taille="l">Cette page n’est pas sur le plan de Daloa.</Texte>
        <Capsule href="/" couleur="corail" taille="l">
          Retour à l’accueil
        </Capsule>
        <Antilope className={styles.antilope} />
      </Lobe>
    </Coque>
  );
}
