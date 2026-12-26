import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import styles from "./Champ.module.css";
import { MarqueObligatoire, MessageChamp, relierMessages } from "./MessageChamp";
import { typographier } from "./Texte.typo";

export interface PropsChamp extends ComponentPropsWithRef<"input"> {
  label: ReactNode;
  aide?: ReactNode;
  erreur?: ReactNode;
  libelleObligatoire?: string;
  libelleErreur?: string;
}

/** Champ sur une ligne. `className` habille le bloc ; les autres attributs vont à l’input. */
export function Champ({
  label,
  aide,
  erreur,
  libelleObligatoire,
  libelleErreur,
  className,
  id: idDonne,
  type = "text",
  "aria-describedby": autres,
  ...reste
}: PropsChamp) {
  const idAuto = useId();
  const id = idDonne ?? idAuto;
  const { idAide, idErreur, decritPar, invalide } = relierMessages(id, aide, erreur, autres);

  return (
    <div className={[styles.bloc, className ?? ""].filter(Boolean).join(" ")}>
      <label className={styles.label} htmlFor={id}>
        {typographier(label)}
        {reste.required ? (
          <MarqueObligatoire masquee>{libelleObligatoire}</MarqueObligatoire>
        ) : null}
      </label>
      {aide ? <MessageChamp id={idAide}>{aide}</MessageChamp> : null}
      <input
        aria-invalid={invalide}
        {...reste}
        id={id}
        type={type}
        aria-describedby={decritPar}
        className={styles.controle}
      />
      {erreur ? (
        <MessageChamp type="erreur" id={idErreur} libelleErreur={libelleErreur}>
          {erreur}
        </MessageChamp>
      ) : null}
    </div>
  );
}
