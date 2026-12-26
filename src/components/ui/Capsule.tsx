import Link from "next/link";
import type { ComponentPropsWithRef, ReactNode } from "react";

import styles from "./Capsule.module.css";

export type CouleurCapsule = "jaune" | "corail" | "bleu" | "lilas" | "terre" | "eau";
export type IconeCapsule = "fleche" | "retour" | "repere" | "croix" | "coche" | "point";

const TRACES: Record<Exclude<IconeCapsule, "point">, string> = {
  fleche: "M3 9h12M10 4l5 5-5 5",
  retour: "M15 9H3M8 4L3 9l5 5",
  repere: "M9 16C5.5 12.2 4 9.8 4 7.2a5 5 0 0 1 10 0C14 9.8 12.5 12.2 9 16Z",
  croix: "M4 4l10 10M14 4L4 14",
  coche: "M3.5 9.5l4 4 7-9",
};

interface PropsCommunes {
  couleur?: CouleurCapsule;
  taille?: "s" | "m" | "l";
  /** Dessin de la pastille ; « point » la réduit à un point, pour les places étroites. */
  icone?: IconeCapsule;
  /** Force l’état actif (pastille à l’avant). */
  actif?: boolean;
  className?: string;
  children: ReactNode;
}

type PropsLien = PropsCommunes & { href: string } & Omit<
    ComponentPropsWithRef<typeof Link>,
    keyof PropsCommunes | "href"
  >;
type PropsBouton = PropsCommunes & { href?: undefined } & Omit<
    ComponentPropsWithRef<"button">,
    keyof PropsCommunes
  >;

export type PropsCapsule = PropsLien | PropsBouton;

export function Pastille({ icone }: { icone: IconeCapsule }) {
  return (
    <span className={styles.pastille} aria-hidden="true">
      {icone === "point" ? null : (
        <svg viewBox="0 0 18 18">
          <path d={TRACES[icone]} />
        </svg>
      )}
    </span>
  );
}

/** Commande du site : un lien si `href` est donné, un bouton sinon. */
export function Capsule({
  couleur = "jaune",
  taille = "m",
  icone = "fleche",
  actif,
  className,
  children,
  ...reste
}: PropsCapsule) {
  const communes = {
    className: [
      styles.capsule,
      styles[couleur],
      styles[taille],
      icone === "point" ? styles.point : "",
      className ?? "",
    ]
      .filter(Boolean)
      .join(" "),
    "data-actif": actif || undefined,
  };
  const contenu = (
    <>
      <span className={styles.libelle}>{children}</span>
      <Pastille icone={icone} />
    </>
  );

  if (reste.href !== undefined) {
    return (
      <Link {...reste} {...communes}>
        {contenu}
      </Link>
    );
  }
  return (
    <button type="button" {...reste} {...communes}>
      {contenu}
    </button>
  );
}
