import { Fragment, type ReactNode } from "react";

import { typographier } from "@/components/ui/Texte.typo";

/** « t-shirt » ne se coupe pas au trait d’union en bout de ligne. */
export function insecable(texte: string): ReactNode {
  return texte
    .split(/(t-shirt)/i)
    .map((morceau, rang) =>
      rang % 2 ? (
        <span key={rang} style={{ whiteSpace: "nowrap" }}>
          {morceau}
        </span>
      ) : (
        <Fragment key={rang}>{typographier(morceau)}</Fragment>
      ),
    );
}
