import styles from "./Fiche.module.css";

/** Logo sur une plaque blanche : ni recoloré, ni déformé. Le site assombrit la plaque d’un logo très clair. */
export function PlaqueLogo({ src, alt }: { src: string | null; alt: string }) {
  return (
    <span className={styles.plaque}>
      {src ? (
        // Route privée ou fichier local : hors de portée de l’optimiseur d’images.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} decoding="async" />
      ) : (
        <span>Pas de logo</span>
      )}
    </span>
  );
}
