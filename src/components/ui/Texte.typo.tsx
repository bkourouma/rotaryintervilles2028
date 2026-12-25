import { Fragment, type ReactNode } from "react";

const INSECABLE = "\u00A0";
const FINE_INSECABLE = "\u202F";

/** Espaces insécables françaises : guillemets, deux-points, points doubles, nombres et unités. */
export function espacer(texte: string): string {
  return texte
    .replace(/« ?/g, `«${INSECABLE}`)
    .replace(/ ?»/g, `${INSECABLE}»`)
    .replace(/ :/g, `${INSECABLE}:`)
    .replace(/ ([;!?])/g, `${FINE_INSECABLE}$1`)
    // L’approche serrée du site écrase l’espace fine : les milliers prennent l’espace pleine.
    .replace(/(\d)[ \u202F](?=\d{3}\b)/g, `$1${INSECABLE}`)
    .replace(/(\d) (?=\p{L})/gu, `$1${INSECABLE}`);
}

/** Texte français composé : espaces insécables et ordinaux en exposant (45e → 45ᵉ). */
export function typographier(contenu: ReactNode): ReactNode {
  if (typeof contenu !== "string") return contenu;
  const morceaux = espacer(contenu).split(/(?<=\d)e(?![\p{L}\d])/u);
  return morceaux.map((morceau, rang) => (
    <Fragment key={rang}>
      {rang > 0 ? <sup>e</sup> : null}
      {morceau}
    </Fragment>
  ));
}
