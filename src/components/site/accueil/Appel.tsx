import { Capsule } from "@/components/ui/Capsule";

import styles from "./Appel.module.css";

/** Les deux inscriptions, à la même taille en ouverture et en fermeture de page. */
export function Appel({ className }: { className?: string }) {
  return (
    <div className={[styles.appel, className].filter(Boolean).join(" ")}>
      <Capsule href="/inscription" couleur="corail" taille="l" className={styles.inscrire}>
        S’inscrire
      </Capsule>
      <Capsule href="/inscription/club" couleur="lilas" icone="point" className={styles.club}>
        Inscrire mon club
      </Capsule>
    </div>
  );
}
