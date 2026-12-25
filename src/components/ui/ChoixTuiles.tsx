import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import styles from "./ChoixTuiles.module.css";
import { MarqueObligatoire, MessageChamp, relierMessages } from "./MessageChamp";
import { typographier } from "./Texte.typo";

export interface OptionTuile {
  valeur: string;
  libelle: ReactNode;
  tarif: ReactNode;
  detail?: ReactNode;
  disabled?: boolean;
}

export interface PropsChoixTuiles
  extends Omit<ComponentPropsWithRef<"fieldset">, "defaultValue"> {
  legende: ReactNode;
  name: string;
  options: readonly OptionTuile[];
  defaultValue?: string;
  requis?: boolean;
  aide?: ReactNode;
  erreur?: ReactNode;
  libelleObligatoire?: string;
  libelleErreur?: string;
}

/** Choix unique en grandes tuiles (les formules). */
export function ChoixTuiles({
  legende,
  name,
  options,
  defaultValue,
  requis = false,
  aide,
  erreur,
  libelleObligatoire,
  libelleErreur,
  className,
  id: idDonne,
  "aria-describedby": autres,
  ...reste
}: PropsChoixTuiles) {
  const idAuto = useId();
  const id = idDonne ?? idAuto;
  const { idAide, idErreur, decritPar, invalide } = relierMessages(id, aide, erreur, autres);
  const idLegende = `${id}-legende`;

  return (
    <fieldset
      {...reste}
      id={id}
      className={[styles.groupe, className ?? ""].filter(Boolean).join(" ")}
      role="radiogroup"
      aria-labelledby={idLegende}
      aria-required={requis || undefined}
      aria-invalid={invalide}
      aria-describedby={decritPar}
    >
      <legend id={idLegende} className={styles.legende}>
        {typographier(legende)}
        {requis ? <MarqueObligatoire masquee>{libelleObligatoire}</MarqueObligatoire> : null}
      </legend>
      {aide ? (
        <MessageChamp id={idAide} className={styles.aide}>
          {aide}
        </MessageChamp>
      ) : null}
      <div className={styles.tuiles}>
        {options.map((option, rang) => {
          const base = `${id}-${rang}`;
          return (
            <label key={option.valeur} className={styles.tuile}>
              <input
                className={styles.natif}
                type="radio"
                name={name}
                value={option.valeur}
                defaultChecked={option.valeur === defaultValue}
                disabled={option.disabled}
                required={requis}
                aria-labelledby={`${base}-libelle ${base}-tarif`}
                aria-describedby={option.detail ? `${base}-detail` : undefined}
              />
              <span className={styles.rail} aria-hidden="true">
                <span className={styles.pastille}>
                  <svg viewBox="0 0 18 18">
                    <path d="M3.5 9.5l4 4 7-9" />
                  </svg>
                </span>
              </span>
              <span id={`${base}-libelle`} className={styles.libelle}>
                {typographier(option.libelle)}
              </span>
              <span id={`${base}-tarif`} className={styles.tarif}>
                {typographier(option.tarif)}
              </span>
              {option.detail ? (
                <span id={`${base}-detail`} className={styles.detail}>
                  {typographier(option.detail)}
                </span>
              ) : null}
            </label>
          );
        })}
      </div>
      {erreur ? (
        <div className={styles.erreur}>
          <MessageChamp type="erreur" id={idErreur} libelleErreur={libelleErreur}>
            {erreur}
          </MessageChamp>
        </div>
      ) : null}
    </fieldset>
  );
}
