"use client";

import {
  type FormEvent,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { apostrophes } from "@/components/admin/format";
import {
  type ActionFormulaire,
  ETAT_INITIAL,
} from "@/components/admin/etatFormulaire";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { MessageChamp } from "@/components/ui/MessageChamp";
import { espacer } from "@/components/ui/Texte.typo";

import styles from "./FormulaireChamps.module.css";
import { refusCsv, trierErreursImport } from "./importation";

export function FormulaireImport({
  action,
  retour,
}: {
  action: ActionFormulaire;
  retour: string;
}) {
  const id = useId();
  const [etat, soumettre, attente] = useActionState(
    action,
    ETAT_INITIAL,
    retour,
  );
  const [refus, setRefus] = useState<string | null>(null);
  const bandeau = useRef<HTMLDivElement>(null);
  const rapport = etat.erreurs ? trierErreursImport(etat.erreurs) : null;

  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  function controler(evenement: FormEvent<HTMLFormElement>) {
    const fichier = new FormData(evenement.currentTarget).get("fichier");
    if (!(fichier instanceof File)) return;
    const motif = refusCsv(fichier.name, fichier.size);
    setRefus(motif);
    if (motif) evenement.preventDefault();
  }

  return (
    <form
      action={soumettre}
      onSubmit={controler}
      className={styles.formulaire}
      aria-busy={attente || undefined}
    >
      {rapport ? (
        <Bandeau
          ref={bandeau}
          tabIndex={-1}
          type="erreur"
          titre="Rien n’a été importé"
        >
          {rapport.generales.map((message) => (
            <p key={message}>{espacer(apostrophes(message))}</p>
          ))}
          {rapport.lignes.length > 0 ? (
            <>
              <p>
                {espacer(
                  "Corrigez ces lignes du fichier, puis importez-le de nouveau :",
                )}
              </p>
              <ul>
                {rapport.lignes.map(({ numero, messages }) => (
                  <li key={numero}>
                    {espacer(
                      `Ligne ${numero} : ${apostrophes(messages.join(" "))}`,
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Bandeau>
      ) : null}
      <label htmlFor={id}>Fichier CSV</label>
      <MessageChamp id={`${id}-aide`}>
        Format « CSV UTF-8 », point-virgule, 600 Ko et 1 000 lignes au plus.
      </MessageChamp>
      <input
        id={id}
        name="fichier"
        type="file"
        accept=".csv,text/csv"
        required
        aria-describedby={refus ? `${id}-aide ${id}-erreur` : `${id}-aide`}
        aria-invalid={refus ? true : undefined}
        onChange={(evenement) => {
          const choisi = evenement.currentTarget.files?.[0];
          setRefus(choisi ? refusCsv(choisi.name, choisi.size) : null);
        }}
      />
      {refus ? (
        <MessageChamp type="erreur" id={`${id}-erreur`}>
          {refus}
        </MessageChamp>
      ) : null}
      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? "Import en cours" : "Importer les lignes"}
      </Capsule>
    </form>
  );
}
