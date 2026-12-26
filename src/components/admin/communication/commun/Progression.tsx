import styles from "./Progression.module.css";

/** Jauge d’un envoi. La phrase dit tout : la barre n’est qu’un repère visuel. */
export function Progression({
  faits,
  total,
  children,
}: {
  faits: number;
  total: number;
  /** Phrase lue et affichée, ex. « 12 envoyés sur 40 ». */
  children: string;
}) {
  const part = total > 0 ? Math.min(100, (faits / total) * 100) : 0;
  return (
    <div className={styles.progression}>
      <p>{children}</p>
      <span className={styles.piste} aria-hidden="true">
        <span style={{ inlineSize: `${part}%` }} />
      </span>
    </div>
  );
}
