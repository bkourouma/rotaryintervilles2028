import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import styles from "./ChoixCapsules.module.css";
import { MarqueObligatoire, MessageChamp, relierMessages } from "./MessageChamp";
import { typographier } from "./Texte.typo";

export interface OptionChoix {
  valeur: string;
  libelle: ReactNode;
  disabled?: boolean;
  /** Pour une case isolée à cocher obligatoirement (consentement). */
  required?: boolean;
}

export interface PropsChoixCapsules
  extends Omit<ComponentPropsWithRef<"fieldset">, "defaultValue"> {
  legende: ReactNode;
  name: string;
  options: readonly OptionChoix[];
  type?: "radio" | "checkbox";
  defaultValue?: string | readonly string[];
  /** Affiche « obligatoire » ; impose aussi un choix natif pour les boutons radio. */
  requis?: boolean;
  aide?: ReactNode;
  erreur?: ReactNode;
  /** Une capsule par ligne. */
  empile?: boolean;
  libelleObligatoire?: string;
  libelleErreur?: string;
}

export function ChoixCapsules({
  legende,
  name,
  options,
  type = "radio",
  defaultValue,
  requis = false,
  aide,
  erreur,
  empile = false,
  libelleObligatoire,
  libelleErreur,
  className,
  id: idDonne,
  "aria-describedby": autres,
  ...reste
}: PropsChoixCapsules) {
  const idAuto = useId();
  const id = idDonne ?? idAuto;
  const { idAide, idErreur, decritPar, invalide } = relierMessages(id, aide, erreur, autres);
  const idLegende = `${id}-legende`;
  const radio = type === "radio";
  const coches = typeof defaultValue === "string" ? [defaultValue] : (defaultValue ?? []);

  return (
    <fieldset
      {...reste}
      id={id}
      className={[styles.groupe, className ?? ""].filter(Boolean).join(" ")}
      /* Le rôle radiogroup admet aria-required et aria-invalid, pas le groupe simple. */
      role={radio ? "radiogroup" : undefined}
      aria-labelledby={radio ? idLegende : undefined}
      aria-required={(radio && requis) || undefined}
      aria-invalid={radio ? invalide : undefined}
      aria-describedby={decritPar}
    >
      <legend id={idLegende} className={styles.legende}>
        {typographier(legende)}
        {requis ? (
          <MarqueObligatoire masquee={radio}>{libelleObligatoire}</MarqueObligatoire>
        ) : null}
      </legend>
      {aide ? (
        <MessageChamp id={idAide} className={styles.aide}>
          {aide}
        </MessageChamp>
      ) : null}
      <div className={[styles.choix, empile ? styles.empile : ""].filter(Boolean).join(" ")}>
        {options.map((option) => (
          <label key={option.valeur} className={styles.capsule}>
            <input
              className={styles.natif}
              type={type}
              name={name}
              value={option.valeur}
              defaultChecked={coches.includes(option.valeur)}
              disabled={option.disabled}
              required={option.required ?? (radio && requis)}
              aria-invalid={radio ? undefined : invalide}
            />
            <span className={styles.libelle}>{typographier(option.libelle)}</span>
            <span className={styles.pastille} aria-hidden="true">
              <svg viewBox="0 0 18 18">
                <path d="M3.5 9.5l4 4 7-9" />
              </svg>
            </span>
          </label>
        ))}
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
