"use client";

import { type FormEvent, useActionState, useEffect, useRef, useState } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { espacer } from "@/components/ui/Texte.typo";
import { ZoneTexte } from "@/components/ui/ZoneTexte";

import { trierErreursImport } from "../../finances/budget/importation";
import { accorder, apostrophes } from "../../format";
import { CHEMIN_ENTREPRISES, CHEMIN_IMPORT } from "../chemins";
import styles from "./Entreprises.module.css";
import { type EtatImport, soumettreImport } from "./importer";
import { fichierChoisi, refusImport } from "./saisie";

export function FormulaireImport() {
  const [etat, soumettre, attente] = useActionState(
    soumettreImport,
    {} as EtatImport,
    CHEMIN_IMPORT,
  );
  const [refus, setRefus] = useState<string | null>(null);
  const bandeau = useRef<HTMLDivElement>(null);
  const rapport = etat.erreurs ? trierErreursImport(etat.erreurs) : null;
  const { bilan } = etat;

  useEffect(() => {
    if (etat.erreurs || etat.bilan) bandeau.current?.focus();
  }, [etat]);

  function controler(evenement: FormEvent<HTMLFormElement>) {
    const saisies = new FormData(evenement.currentTarget);
    const motif = refusImport(
      fichierChoisi(saisies.get("fichier")),
      String(saisies.get("contenu") ?? ""),
    );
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
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="Rien n’a été importé">
          {rapport.generales.map((message) => (
            <p key={message}>{espacer(apostrophes(message))}</p>
          ))}
          {rapport.lignes.length > 0 ? (
            <>
              <p>Corrigez ces lignes, puis importez de nouveau&nbsp;:</p>
              <ul className={styles.rapport}>
                {rapport.lignes.map(({ numero, messages }) => (
                  <li key={numero}>
                    {espacer(`Ligne ${numero} : ${apostrophes(messages.join(" "))}`)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Bandeau>
      ) : null}
      {bilan ? (
        <Bandeau
          ref={bandeau}
          tabIndex={-1}
          type="information"
          titre={
            bilan.creees === 0 ? "Aucune entreprise nouvelle" : "Import terminé, avec des doublons"
          }
        >
          <p>
            {accorder(bilan.creees, "entreprise créée", "entreprises créées")},{" "}
            {accorder(bilan.contactsCrees, "contact créé", "contacts créés")}. Les lignes
            suivantes n’ont rien créé ni modifié&nbsp;:
          </p>
          <ul className={styles.rapport}>
            {bilan.doublons.map(({ ligne, raisonSociale, motif }) => (
              <li key={ligne}>
                {espacer(`Ligne ${ligne}, « ${raisonSociale} » : ${apostrophes(motif)}`)}
              </li>
            ))}
          </ul>
          <Capsule href={CHEMIN_ENTREPRISES} couleur="lilas" taille="s">
            Voir les entreprises
          </Capsule>
        </Bandeau>
      ) : null}
      <Champ
        label="Fichier CSV"
        aide="Format « CSV UTF-8 », point-virgule, 500 entreprises au plus."
        name="fichier"
        type="file"
        accept=".csv,text/csv"
      />
      <ZoneTexte
        label="Ou collez le texte du fichier"
        aide="Une entreprise par ligne, les valeurs séparées par un point-virgule."
        name="contenu"
        rows={6}
        defaultValue={etat.contenu}
        autoComplete="off"
        spellCheck={false}
      />
      {refus ? (
        <Bandeau type="erreur" titre="Envoi impossible">
          {refus}
        </Bandeau>
      ) : null}
      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? "Import en cours" : "Importer les entreprises"}
      </Capsule>
    </form>
  );
}
