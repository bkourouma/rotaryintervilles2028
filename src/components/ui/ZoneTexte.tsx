import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import communs from "./Champ.module.css";
import { MarqueObligatoire, MessageChamp, relierMessages } from "./MessageChamp";
import { typographier } from "./Texte.typo";
import styles from "./ZoneTexte.module.css";

export interface PropsZoneTexte extends ComponentPropsWithRef<"textarea"> {
  label: ReactNode;
  aide?: ReactNode;
  erreur?: ReactNode;
  libelleObligatoire?: string;
  libelleErreur?: string;
}

export function ZoneTexte({
  label,
  aide,
  erreur,
  libelleObligatoire,
  libelleErreur,
  className,
  id: idDonne,
  rows = 5,
  "aria-describedby": autres,
  ...reste
}: PropsZoneTexte) {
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
      <textarea
        aria-invalid={invalide}
        {...reste}
        id={id}
        rows={rows}
        aria-describedby={decritPar}
        className={`${communs.controle} ${styles.zone}`}
      />
      {erreur ? (
        <MessageChamp type="erreur" id={idErreur} libelleErreur={libelleErreur}>
          {erreur}
        </MessageChamp>
      ) : null}
    </div>
  );
}
