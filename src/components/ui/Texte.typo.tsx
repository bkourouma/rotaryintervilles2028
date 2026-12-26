import { Fragment, type ReactNode } from "react";

const INSECABLE = "\u00A0";
const FINE_INSECABLE = "\u202F";

/** Une espace insécable déjà présente est gardée telle quelle : on n’en ajoute pas une seconde. */
const insecableDejaLa = (suite: string, defaut: string) =>
  suite.match(/[\u00A0\u202F]/)?.[0] ?? defaut;

/** Espaces insécables françaises : guillemets, deux-points, points doubles, nombres et unités. */
export function espacer(texte: string): string {
  return texte
    .replace(/«[ \u00A0\u202F]*/g, (m) => `«${insecableDejaLa(m, INSECABLE)}`)
    .replace(/[ \u00A0\u202F]*»/g, (m) => `${insecableDejaLa(m, INSECABLE)}»`)
    .replace(/[ \u00A0\u202F]+:/g, (m) => `${insecableDejaLa(m, INSECABLE)}:`)
    .replace(/[ \u00A0\u202F]+([;!?])/g, (m, ponctuation: string) => {
      return `${insecableDejaLa(m, FINE_INSECABLE)}${ponctuation}`;
    })
    // L’approche serrée du site écrase l’espace fine : les milliers prennent l’espace pleine.
    .replace(/(\d)[ \u202F](?=\d{3}\b)/g, `$1${INSECABLE}`)
    // Nombres et ordinaux (45e Réunion) : l’espace qui suit reste insécable.
    .replace(/(\d(?:e)?) (?=\p{L})/gu, `$1${INSECABLE}`);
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
