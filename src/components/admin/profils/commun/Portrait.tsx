import styles from "./Portrait.module.css";

const TAILLES = [160, 480, 960] as const;

/** Photo servie aux comptes connectés : jamais par l’optimiseur d’images de Next. */
export const adressePhoto = (photoId: string, taille: (typeof TAILLES)[number]) =>
  `/api/profils/annuaire/photo/${photoId}?taille=${taille}`;

/** Portrait carré ; sans photo, les initiales tiennent la place. */
export function Portrait({
  photoId,
  nom,
  largeur,
  className,
}: {
  photoId: string | null;
  /** Nom affiché : texte alternatif et initiales. */
  nom: string;
  /** Largeur d’affichage visée, en pixels CSS. */
  largeur: number;
  className?: string;
}) {
  const classes = className ? `${styles.portrait} ${className}` : styles.portrait;
  if (!photoId) {
    const initiales = nom
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((mot) => mot[0].toLocaleUpperCase("fr"))
      .join("");
    return (
      <span className={classes} style={{ inlineSize: largeur }} aria-hidden="true">
        {initiales}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- l’optimiseur garderait une photo retirée
    <img
      className={classes}
      src={adressePhoto(photoId, largeur > 240 ? 480 : 160)}
      srcSet={TAILLES.map((t) => `${adressePhoto(photoId, t)} ${t}w`).join(", ")}
      sizes={`${largeur}px`}
      width={largeur}
      height={largeur}
      loading="lazy"
      alt={nom}
    />
  );
}
