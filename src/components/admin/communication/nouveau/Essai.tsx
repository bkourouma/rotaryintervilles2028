"use client";

import { type ReactNode, useActionState, useEffect, useRef } from "react";

import { Capsule } from "@/components/ui/Capsule";

import { CorpsFormulaire } from "../../FormulaireAction";
import { soumettreEssai } from "./actions";
import type { EtatEssai } from "./etat";
import styles from "./Nouveau.module.css";

const ANCRE = "essai";

interface PropsEssai {
  campagneId: string;
  retour: string;
  children: ReactNode;
}

/** « M’envoyer un essai ». Par lien WhatsApp, l’essai est un lien à ouvrir soi-même. */
export function Essai({ campagneId, retour, children }: PropsEssai) {
  const [etat, soumettre, attente] = useActionState<EtatEssai, FormData>(
    soumettreEssai,
    {},
    `${retour}#${ANCRE}`,
  );
  const lien = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (etat.lien) lien.current?.focus();
  }, [etat]);

  return (
    <div id={ANCRE} className={styles.essai}>
      <CorpsFormulaire
        etat={etat}
        soumettre={soumettre}
        attente={attente}
        retour={retour}
        champs={{ campagneId }}
        envoyer="M’envoyer un essai"
        enCours="Essai en cours…"
        couleur="lilas"
        icone="fleche"
      >
        {children}
      </CorpsFormulaire>
      {etat.lien ? (
        <div ref={lien} tabIndex={-1} role="status" className={styles.pile}>
          <p>Votre essai est prêt. Ouvrez-le&nbsp;: le message s’affiche dans votre WhatsApp.</p>
          <Capsule href={etat.lien} target="_blank" rel="noopener noreferrer" prefetch={false}>
            Ouvrir mon essai
          </Capsule>
        </div>
      ) : null}
    </div>
  );
}
