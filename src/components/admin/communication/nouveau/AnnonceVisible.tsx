"use client";

import { type ReactNode, useEffect, useRef } from "react";

import { ANCRE_ANNONCE } from "./etat";
import styles from "./Nouveau.module.css";

/**
 * Un refus d’envoi s’annonce en tête de page alors que l’auteur est en bas : il est ramené sous
 * ses yeux. Sans JavaScript, l’ancre de l’adresse suffit ; avec, un second refus arrive à la même
 * adresse et le navigateur ne défile plus.
 */
export function AnnonceVisible({ children }: { children: ReactNode }) {
  const zone = useRef<HTMLDivElement>(null);
  useEffect(() => {
    zone.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: "nearest" });
  }, [children]);
  return (
    <div ref={zone} id={ANCRE_ANNONCE} className={styles.annonce}>
      {children}
    </div>
  );
}
