import type { ComponentPropsWithRef, ReactNode } from "react";

import styles from "./Bandeau.module.css";
import { typographier } from "./Texte.typo";

export type TypeBandeau = "information" | "succes" | "erreur";

export interface PropsBandeau extends Omit<ComponentPropsWithRef<"div">, "title"> {
  type?: TypeBandeau;
  titre?: ReactNode;
  /** Nature du message : visible pour une erreur, lue seulement sinon. */
  libelleType?: string;
  children?: ReactNode;
}

const LIBELLES: Record<TypeBandeau, string> = {
  information: "Information",
  succes: "Succès",
  erreur: "Erreur",
};

const TRACES: Record<TypeBandeau, string> = {
  information: "M9 8v6M9 4v.01",
  succes: "M3.5 9.5l4 4 7-9",
  erreur: "M9 4v6M9 14v.01",
};

/** Message de page. L’erreur est annoncée aussitôt (alert), le reste poliment (status). */
export function Bandeau({
  type = "information",
  titre,
  libelleType = LIBELLES[type],
  className,
  children,
  ...reste
}: PropsBandeau) {
  return (
    <div
      role={type === "erreur" ? "alert" : "status"}
      {...reste}
      className={[styles.bandeau, styles[type], className ?? ""].filter(Boolean).join(" ")}
    >
      <svg className={styles.icone} viewBox="0 0 18 18" aria-hidden="true">
        <path d={TRACES[type]} />
      </svg>
      <div className={styles.corps}>
        <span className={type === "erreur" ? styles.nature : "lecteur-seul"}>{libelleType}</span>
        <span className="lecteur-seul">{"\u00A0: "}</span>
        {titre ? <p className={styles.titre}>{typographier(titre)}</p> : null}
        {children ? <div className={styles.texte}>{typographier(children)}</div> : null}
      </div>
    </div>
  );
}
