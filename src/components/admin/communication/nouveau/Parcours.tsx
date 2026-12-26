"use client";

import { type ReactNode, useActionState, useEffect } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Etapes } from "@/components/ui/Etapes";
import { Titre } from "@/components/ui/Titre";

import { neutraliser } from "../../format";
import { avancer } from "./actions";
import { ETAPES } from "./affichage";
import type { CiblesPermises } from "./cibles";
import { EtapeCanal } from "./EtapeCanal";
import { EtapeDestinataires } from "./EtapeDestinataires";
import { EtapeMessage, type ModelePropose } from "./EtapeMessage";
import { ANCRES, type EtatParcours, FORMULAIRE_MODIFIER } from "./etat";
import styles from "./Nouveau.module.css";
import { CHAMPS, CHAMPS_ETAPE } from "./saisie";
import type { CanauxPossibles } from "./verification";

const TITRES = {
  1: "Comment et pourquoi écrire",
  2: "À qui écrire",
  3: "Le message",
} as const;

/** Bouton par défaut de la touche Entrée : jamais celui qui remplace le texte ou recule. */
const PAR_DEFAUT = { 1: "continuer", 2: "apercu", 3: "apercu" } as const;

interface PropsParcours {
  initial: EtatParcours;
  /** Adresse de la page, brouillon compris (envoi sans JavaScript). */
  adresse: string;
  cibles: CiblesPermises;
  canaux: CanauxPossibles;
  modeles: readonly ModelePropose[];
  /** Étape 4, écrite par le serveur d’après le brouillon enregistré. */
  verification?: ReactNode;
}

/**
 * Les étapes 1 à 3 sont un seul formulaire, dont le serveur rend l’état suivant. Les choix des
 * autres étapes voyagent en champs cachés : ni cookie, ni adresse. L’étape 4 n’a aucune saisie
 * en mémoire : elle montre le brouillon tel qu’il est en base.
 */
export function Parcours({
  initial,
  adresse,
  cibles,
  canaux,
  modeles,
  verification,
}: PropsParcours) {
  const [etat, soumettre, attente] = useActionState(
    avancer,
    initial,
    `${adresse}#${ANCRES.etape}`,
  );
  const { etape, saisie, tour, erreurs, note } = etat;
  const focus = note ? "note" : (etat.focus ?? "etape");

  useEffect(() => {
    if (tour > 0) document.getElementById(ANCRES[focus])?.focus();
  }, [tour, focus]);

  const visibles: readonly string[] = etape === 4 ? [] : CHAMPS_ETAPE[etape];
  const horsChamps = Object.entries(erreurs ?? {}).flatMap(([champ, messages]) =>
    visibles.includes(champ) || champ === "modele" || champ === "destinataire" ? [] : messages,
  );
  const refus = erreurs ? (
    <Bandeau id={ANCRES.erreur} tabIndex={-1} type="erreur" titre="Ce n’est pas encore possible">
      {horsChamps.length > 0
        ? horsChamps.map((message) => <p key={message}>{neutraliser(message)}</p>)
        : "Corrigez les champs signalés ci-dessous. Vos saisies sont conservées."}
    </Bandeau>
  ) : null;
  const etapes = (
    <Etapes etapes={ETAPES} courante={etape} libelleNavigation="Étapes du message" />
  );
  const campagneId = etat.campagneId ?? initial.campagneId;

  if (etape === 4) {
    return (
      <div className={styles.parcours}>
        {etapes}
        {refus}
        {/* Ses boutons « Modifier » sont dans la vérification, à côté de ce qu’ils changent. */}
        <form id={FORMULAIRE_MODIFIER} action={soumettre}>
          <input type="hidden" name="etape" value="4" />
          <input type="hidden" name="campagneId" value={campagneId} />
        </form>
        {verification}
      </div>
    );
  }

  return (
    <div className={styles.parcours}>
      {etapes}
      <form
        key={tour}
        action={soumettre}
        className={styles.formulaire}
        aria-busy={attente || undefined}
        noValidate
      >
        <button type="submit" name="intention" value={PAR_DEFAUT[etape]} hidden tabIndex={-1} />
        <input type="hidden" name="etape" value={etape} />
        {campagneId ? <input type="hidden" name="campagneId" value={campagneId} /> : null}
        {CHAMPS.filter((champ) => !visibles.includes(champ)).flatMap((champ) =>
          (saisie[champ] ?? []).map((valeur) => (
            <input key={`${champ}=${valeur}`} type="hidden" name={champ} value={valeur} />
          )),
        )}
        <Titre niveau={2} taille="m" id={ANCRES.etape} tabIndex={-1}>
          {TITRES[etape]}
        </Titre>
        {refus}
        {note ? (
          <Bandeau id={ANCRES.note} tabIndex={-1}>
            {neutraliser(note)}
          </Bandeau>
        ) : null}
        {etape === 1 ? <EtapeCanal etat={etat} canaux={canaux} attente={attente} /> : null}
        {etape === 2 ? <EtapeDestinataires etat={etat} cibles={cibles} attente={attente} /> : null}
        {etape === 3 ? <EtapeMessage etat={etat} modeles={modeles} attente={attente} /> : null}
      </form>
    </div>
  );
}
