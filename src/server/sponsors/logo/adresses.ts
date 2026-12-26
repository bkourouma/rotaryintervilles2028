// Adresses d'un logo, prêtes pour une balise `<img>`. Module pur.

export interface ImageLogo {
  /** Plus grande déclinaison. */
  src: string;
  /** Toutes les déclinaisons, en largeur (`w`) : à accompagner de l'attribut `sizes`. */
  srcSet: string;
  /** Dimensions de `src`, pour réserver la place. */
  largeur: number;
  hauteur: number;
}

interface Declinaison {
  taille: string;
  largeur: number;
  hauteur: number;
}

/** À passer à `select` : jamais `nomStockage`. */
export const CHAMPS_IMAGE_LOGO = {
  id: true,
  declinaisons: { select: { taille: true, largeur: true, hauteur: true } },
} as const;

export interface LogoEnregistre {
  /** Identifiant public du logo. */
  id: string;
  declinaisons: Declinaison[];
}

/** La déclinaison demandée ; sans demande, la plus grande. */
export function choisirDeclinaison<T extends Declinaison>(
  declinaisons: T[],
  taille: string | null,
): T | undefined {
  return taille === null
    ? parTaille(declinaisons).at(-1)
    : declinaisons.find((declinaison) => declinaison.taille === taille);
}

const parTaille = <T extends Declinaison>(declinaisons: T[]) =>
  [...declinaisons].sort((a, b) => a.largeur - b.largeur || a.hauteur - b.hauteur);

function versImage(chemin: string, declinaisons: Declinaison[], suite = ""): ImageLogo | null {
  const rangees = parTaille(declinaisons);
  const grande = rangees.at(-1);
  if (!grande) return null;
  const adresse = ({ taille }: Declinaison) =>
    `${chemin}?taille=${encodeURIComponent(taille)}${suite}`;
  return {
    src: adresse(grande),
    srcSet: rangees.map((d) => `${adresse(d)} ${d.largeur}w`).join(", "),
    largeur: grande.largeur,
    hauteur: grande.hauteur,
  };
}

/** Adresses publiques : ne répondent que si le sponsor est public. */
export function imagePublique({ id, declinaisons }: LogoEnregistre): ImageLogo | null {
  return versImage(`/api/sponsors/logo/${id}`, declinaisons);
}

/** Adresses pour les habilités, quelle que soit l'étape. `v` change à chaque nouveau logo. */
export function imagePrivee(
  entrepriseId: string,
  { id, declinaisons }: LogoEnregistre,
): ImageLogo | null {
  return versImage(`/api/sponsors/entreprises/${entrepriseId}/logo`, declinaisons, `&v=${id}`);
}
