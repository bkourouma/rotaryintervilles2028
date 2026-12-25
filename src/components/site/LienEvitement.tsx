import styles from "./LienEvitement.module.css";

export const ID_CONTENU = "contenu";

export function LienEvitement() {
  return (
    <a className={styles.lien} href={`#${ID_CONTENU}`}>
      Aller au contenu
    </a>
  );
}
