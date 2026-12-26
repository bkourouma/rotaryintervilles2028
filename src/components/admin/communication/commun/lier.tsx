import type { ReactNode } from "react";

/**
 * « e-mail » reste d’un seul tenant. La police du site n’a pas le trait d’union insécable
 * (U+2011) : le mot est entouré d’un `nowrap`.
 */
export function lier(texte: string): ReactNode {
  const morceaux = texte.split(/(e-mails?)/i);
  if (morceaux.length === 1) return texte;
  return morceaux.map((morceau, rang) =>
    rang % 2 === 1 ? (
      <span key={rang} style={{ whiteSpace: "nowrap" }}>
        {morceau}
      </span>
    ) : (
      morceau
    ),
  );
}
