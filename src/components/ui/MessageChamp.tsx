import type { HTMLAttributes, ReactNode } from "react";

import styles from "./MessageChamp.module.css";
import { typographier } from "./Texte.typo";

export interface PropsMessageChamp extends HTMLAttributes<HTMLParagraphElement> {
  type?: "aide" | "erreur";
  /** Préfixe de l’erreur, lu par les lecteurs d’écran seulement. */
  libelleErreur?: string;
  children: ReactNode;
}

/** Aide ou erreur d’un champ. L’erreur porte une icône et un préfixe : jamais la couleur seule. */
export function MessageChamp({
  type = "aide",
  libelleErreur = "Erreur\u00A0: ",
  className,
  children,
  ...reste
}: PropsMessageChamp) {
  return (
    <p {...reste} className={[styles[type], className ?? ""].filter(Boolean).join(" ")}>
      {type === "erreur" ? (
        <>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M9 4v6M9 14v.01" />
          </svg>
          <span>
            <span className="lecteur-seul">{libelleErreur}</span>
            {typographier(children)}
          </span>
        </>
      ) : (
        typographier(children)
      )}
    </p>
  );
}

/** Ids et attributs qui relient un contrôle à son aide et à son erreur. */
export function relierMessages(
  id: string,
  aide: ReactNode,
  erreur: ReactNode,
  autres?: string,
) {
  const idAide = aide ? `${id}-aide` : undefined;
  const idErreur = erreur ? `${id}-erreur` : undefined;
  return {
    idAide,
    idErreur,
    decritPar: [idErreur, idAide, autres].filter(Boolean).join(" ") || undefined,
    invalide: erreur ? true : undefined,
  };
}

/** Marque « obligatoire » placée à côté d’un libellé. */
export function MarqueObligatoire({
  children = "obligatoire",
  masquee = false,
}: {
  children?: ReactNode;
  /** Cachée aux lecteurs d’écran quand le contrôle annonce déjà « obligatoire ». */
  masquee?: boolean;
}) {
  return (
    <>
      {" "}
      <span className={styles.obligatoire} aria-hidden={masquee || undefined}>
        {children}
      </span>
    </>
  );
}
