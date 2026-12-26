"use client";

import { useActionState } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ZoneTexte } from "@/components/ui/ZoneTexte";

import { ConfirmationAction } from "../../ConfirmationAction";
import { CHAMP_RETOUR, ETAT_INITIAL } from "../../etatFormulaire";
import { neutraliser } from "../../format";
import type { EtatProjet } from "../socle/conclure";
import { listerNoms } from "../socle/formats";
import { Depliant } from "./Depliant";
import styles from "./Fiche.module.css";
import { erreursDuChamp } from "./saisie";
import {
  soumettreCommentaire,
  soumettreModificationCommentaire,
  soumettreSuppressionCommentaire,
} from "./soumissions";

interface Compte {
  id: string;
  nom: string;
}

export interface CommentaireAffiche {
  id: string;
  texte: string;
  auteur: string;
  /** Dates déjà mises en forme. */
  le: string;
  modifieLe: string | null;
  mentions: Compte[];
  peutModifier: boolean;
  peutSupprimer: boolean;
}

interface PropsCommentaires {
  activiteId: string;
  commentaires: readonly CommentaireAffiche[];
  peutCommenter: boolean;
  /** Personnes mentionnables, sans le compte connecté. */
  comptes: readonly Compte[];
  retour: string;
}

export function Commentaires({
  activiteId,
  commentaires,
  peutCommenter,
  comptes,
  retour,
}: PropsCommentaires) {
  return (
    <div className={styles.pile}>
      {commentaires.length === 0 ? (
        <p>
          {peutCommenter
            ? "Aucun commentaire. Écrivez le premier ci-dessous."
            : "Aucun commentaire."}
        </p>
      ) : (
        <ul className={styles.liste}>
          {commentaires.map((commentaire) => (
            <li key={commentaire.id} className={styles.commentaire}>
              <Commentaire commentaire={commentaire} comptes={comptes} retour={retour} />
            </li>
          ))}
        </ul>
      )}
      {peutCommenter ? <Ajout activiteId={activiteId} comptes={comptes} retour={retour} /> : null}
    </div>
  );
}

function Commentaire({
  commentaire: { id, texte, auteur, le, modifieLe, mentions, peutModifier, peutSupprimer },
  comptes,
  retour,
}: {
  commentaire: CommentaireAffiche;
  comptes: readonly Compte[];
  retour: string;
}) {
  const precision = `le commentaire de ${auteur} du ${le}`;
  // Une mention déjà faite reste cochable même si le compte n’est plus proposé.
  const proposes = [
    ...comptes,
    ...mentions.filter((m) => !comptes.some((c) => c.id === m.id)),
  ];
  return (
    <article className={styles.pile}>
      <p className={styles.signature}>
        <strong>{auteur}</strong>, le {le}
        {modifieLe ? ` (modifié le ${modifieLe})` : null}
      </p>
      <p className={styles.texte}>{texte}</p>
      {mentions.length > 0 ? (
        <p className={styles.trace}>Mentionne {listerNoms(mentions.map((m) => m.nom))}.</p>
      ) : null}
      {peutModifier || peutSupprimer ? (
        <div className={styles.commandes}>
          {peutModifier ? (
            <Modification
              key={`${texte}|${mentions.map((m) => m.id).join()}`}
              id={id}
              texte={texte}
              mentions={mentions.map((m) => m.id)}
              comptes={proposes}
              precision={precision}
              retour={retour}
            />
          ) : null}
          {peutSupprimer ? (
            <ConfirmationAction
              ancre={`supprimer-commentaire-${id}`}
              groupe="commentaire"
              libelle="Supprimer"
              precision={precision}
              couleurLibelle="lilas"
              action={soumettreSuppressionCommentaire}
              retour={retour}
              champs={{ id }}
              envoyer="Supprimer le commentaire"
              enCours="Suppression…"
              couleur="corail"
              icone="croix"
            >
              <p>Ce commentaire ne sera plus affiché à personne.</p>
            </ConfirmationAction>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/** Zone de texte, mentions facultatives et bouton, communs à l’ajout et à la modification. */
function Saisie({
  etat,
  attente,
  comptes,
  initial,
  label,
  envoyer,
}: {
  etat: EtatProjet;
  attente: boolean;
  comptes: readonly Compte[];
  initial: { texte: string; mentions: string[] };
  label: string;
  envoyer: string;
}) {
  const texte = etat.valeurs?.texte ?? initial.texte;
  const mentions = etat.listes?.mentionIds ?? initial.mentions;
  const erreur = (champ: string) =>
    erreursDuChamp(etat.erreurs, champ).map(neutraliser).join(" ") || undefined;
  const autres = Object.entries(etat.erreurs ?? {}).flatMap(([cle, messages]) =>
    cle === "texte" || cle.startsWith("mentionIds") ? [] : messages,
  );
  return (
    <>
      {etat.erreurs ? (
        <Bandeau type="erreur" titre="Le commentaire n’a pas été enregistré">
          {autres.length > 0
            ? autres.map((message) => <p key={message}>{neutraliser(message)}</p>)
            : "Corrigez le champ signalé, puis recommencez."}
        </Bandeau>
      ) : null}
      <ZoneTexte
        name="texte"
        label={label}
        rows={3}
        maxLength={2000}
        required
        defaultValue={texte}
        erreur={erreur("texte")}
      />
      {comptes.length > 0 ? (
        <details
          className={styles.mentions}
          open={mentions.length > 0 || erreur("mentionIds") !== undefined || undefined}
        >
          <summary>Mentionner des personnes (facultatif)</summary>
          <ChoixCapsules
            key={mentions.join()}
            type="checkbox"
            name="mentionIds"
            legende="Personnes à prévenir"
            aide="20 personnes au plus."
            options={comptes.map(({ id, nom }) => ({ valeur: id, libelle: nom }))}
            defaultValue={mentions}
            erreur={erreur("mentionIds")}
          />
        </details>
      ) : null}
      <Capsule type="submit" couleur="terre" icone="coche" disabled={attente}>
        {attente ? "Enregistrement…" : envoyer}
      </Capsule>
    </>
  );
}

function Ajout({
  activiteId,
  comptes,
  retour,
}: {
  activiteId: string;
  comptes: readonly Compte[];
  retour: string;
}) {
  const [etat, soumettre, attente] = useActionState(
    soumettreCommentaire,
    ETAT_INITIAL,
    `${retour}#nouveau-commentaire`,
  );
  return (
    <form
      id="nouveau-commentaire"
      action={soumettre}
      className={styles.formulaire}
      aria-busy={attente || undefined}
      noValidate
    >
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      <input type="hidden" name="activiteId" value={activiteId} />
      <Saisie
        etat={etat}
        attente={attente}
        comptes={comptes}
        initial={{ texte: "", mentions: [] }}
        label="Votre commentaire"
        envoyer="Publier le commentaire"
      />
    </form>
  );
}

function Modification({
  id,
  texte,
  mentions,
  comptes,
  precision,
  retour,
}: {
  id: string;
  texte: string;
  mentions: string[];
  comptes: readonly Compte[];
  precision: string;
  retour: string;
}) {
  const ancre = `modifier-commentaire-${id}`;
  const [etat, soumettre, attente] = useActionState(
    soumettreModificationCommentaire,
    ETAT_INITIAL,
    `${retour}#${ancre}`,
  );
  return (
    <Depliant
      ancre={ancre}
      groupe="commentaire"
      libelle="Modifier"
      precision={precision}
      refuse={etat.erreurs !== undefined}
    >
      <form action={soumettre} className={styles.formulaire} noValidate>
        <input type="hidden" name={CHAMP_RETOUR} value={retour} />
        <input type="hidden" name="id" value={id} />
        <Saisie
          etat={etat}
          attente={attente}
          comptes={comptes}
          initial={{ texte, mentions }}
          label="Commentaire"
          envoyer="Enregistrer le commentaire"
        />
      </form>
    </Depliant>
  );
}
