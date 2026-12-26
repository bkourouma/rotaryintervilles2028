import styles from "./bord.module.css";

/** Barre d’avancement, nombre écrit. Rien pour `null` : aucune activité à mesurer. */
export function Avancement({ valeur, libelle }: { valeur: number | null; libelle: string }) {
  if (valeur === null) return null;
  return (
    <div className={styles.avancement}>
      <progress max={100} value={valeur} aria-label={`Avancement ${libelle}`} />
      <span>{valeur}&nbsp;%</span>
    </div>
  );
}
