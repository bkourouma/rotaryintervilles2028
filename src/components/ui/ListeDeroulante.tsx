import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import communs from "./Champ.module.css";
import styles from "./ListeDeroulante.module.css";
import { MarqueObligatoire, MessageChamp, relierMessages } from "./MessageChamp";
import { typographier } from "./Texte.typo";

export interface OptionListe {
  valeur: string;
  libelle: string;
  disabled?: boolean;
}

export interface PropsListeDeroulante extends ComponentPropsWithRef<"select"> {
  label: ReactNode;
  aide?: ReactNode;
  erreur?: ReactNode;
  /** Options ; on peut aussi passer des `<option>` ou `<optgroup>` en enfants. */
  options?: readonly OptionListe[];
  /** Première ligne, de valeur vide. `null` la retire. */
  invite?: string | null;
  libelleObligatoire?: string;
  libelleErreur?: string;
}

export function ListeDeroulante({
  label,
  aide,
  erreur,
  options,
  invite = "Choisissez",
  libelleObligatoire,
  libelleErreur,
  className,
  id: idDonne,
  children,
  "aria-describedby": autres,
  ...reste
}: PropsListeDeroulante) {
  const idAuto = useId();
  const id = idDonne ?? idAuto;
  const { idAide, idErreur, decritPar, invalide } = relierMessages(id, aide, erreur, autres);

  return (
    <div className={[communs.bloc, className ?? ""].filter(Boolean).join(" ")}>
      <label className={communs.label} htmlFor={id}>
        {typographier(label)}
        {reste.required ? (
          <MarqueObligatoire masquee>{libelleObligatoire}</MarqueObligatoire>
        ) : null}
      </label>
      {aide ? <MessageChamp id={idAide}>{aide}</MessageChamp> : null}
      <span className={styles.cadre}>
        <select
          /* React ne reporte pas un nouveau defaultValue sur un select déjà monté : sans
             cette clé, la réinitialisation après une Server Action perdrait le choix. */
          key={String(reste.defaultValue ?? "")}
          aria-invalid={invalide}
          {...reste}
          id={id}
          aria-describedby={decritPar}
          className={`${communs.controle} ${styles.liste}`}
        >
          {invite === null || reste.multiple ? null : <option value="">{invite}</option>}
          {options?.map((option) => (
            <option key={option.valeur} value={option.valeur} disabled={option.disabled}>
              {option.libelle}
            </option>
          ))}
          {children}
        </select>
        <svg className={styles.chevron} viewBox="0 0 18 18" aria-hidden="true">
          <path d="M4 7l5 5 5-5" />
        </svg>
      </span>
      {erreur ? (
        <MessageChamp type="erreur" id={idErreur} libelleErreur={libelleErreur}>
          {erreur}
        </MessageChamp>
      ) : null}
    </div>
  );
}
