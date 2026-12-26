import Link from "next/link";
import type { ReactNode } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";

import { CHEMINS_PROFILS } from "../../profils/commun/chemins";
import { ConfirmationAction } from "../../ConfirmationAction";
import { Faits } from "../../dossiers/Fiche";
import { accorder, formatDateHeure, neutraliser } from "../../format";
import { CHEMINS } from "../commun/chemins";
import { decrireCible, nomCanal, nomCategorie } from "../envois/affichage";
import { soumettreLancement } from "./actions";
import { parLien, phraseCible, phrasesConfirmation, PRATIQUE_SANS_ACCORD } from "./affichage";
import { Audience } from "./Audience";
import { Essai } from "./Essai";
import { ANCRES, FORMULAIRE_MODIFIER } from "./etat";
import { MessageRendu } from "./MessageRendu";
import { lier } from "@/components/admin/communication/commun/lier";
import styles from "./Nouveau.module.css";
import type { Verification } from "./verification";

/** Rouvre une étape avec le brouillon enregistré. */
function Modifier({ etape, children }: { etape: 1 | 2 | 3; children: string }) {
  return (
    <Capsule
      type="submit"
      form={FORMULAIRE_MODIFIER}
      name="intention"
      value={`aller:${etape}`}
      couleur="lilas"
      taille="s"
      icone="point"
    >
      {children}
    </Capsule>
  );
}

function Phrases({ phrases, children }: { phrases: string[]; children?: ReactNode }) {
  return (
    <div className={styles.pile}>
      {phrases.map((phrase) => (
        <p key={phrase}>{lier(neutraliser(phrase))}</p>
      ))}
      {children}
    </div>
  );
}

/**
 * Étape 4 : le brouillon relu en base, ses destinataires recalculés à l’instant, puis l’essai
 * et les deux façons d’envoyer. L’empreinte de ce qui est affiché part avec la confirmation.
 */
export function VerificationMessage({ campagne, bloquants, controle }: Verification) {
  const { id, canal, modeWhatsApp, categorie, cible } = campagne;
  const retour = CHEMINS.reprendre(id);
  const lien = parLien(campagne);
  const nombre = controle?.audience.nombreDestinataires ?? 0;
  const jumeau = controle?.jumeau;
  const encore = jumeau ? (
    <p>
      <strong>Attention&nbsp;: le même message</strong>{" "}
      {jumeau.planifie ? "est déjà planifié pour le" : "a déjà été lancé le"}{" "}
      {formatDateHeure(jumeau.le)}. Les mêmes personnes le recevraient deux fois.{" "}
      <Link href={CHEMINS.campagne(jumeau.id)}>Voir cet envoi</Link>
    </p>
  ) : null;
  const champs = {
    campagneId: id,
    empreinte: controle?.empreinte ?? "",
    contexte: controle?.contexte ?? "",
  };
  const destinataires = accorder(nombre, "destinataire");

  return (
    <div className={styles.verification}>
      <Titre niveau={2} taille="m" id={ANCRES.etape} tabIndex={-1}>
        Vérifier avant l’envoi
      </Titre>
      <p>Ce message est enregistré en brouillon. Rien ne part avant votre confirmation.</p>

      <section className={styles.cible}>
        <Titre niveau={3}>Qui le recevra</Titre>
        {controle ? (
          <Audience audience={controle.audience} canal={canal} categorie={categorie} />
        ) : null}
        <Faits
          faits={decrireCible(cible).map(({ terme, valeur }) => ({
            terme,
            fait: neutraliser(valeur),
            large: true,
          }))}
        />
        <Modifier etape={2}>Modifier les destinataires</Modifier>
      </section>

      <section className={styles.pile}>
        <Titre niveau={3}>Comment il part</Titre>
        <Faits
          faits={[
            { terme: "Canal", fait: nomCanal({ canal, modeWhatsApp }) },
            { terme: "Catégorie", fait: nomCategorie(categorie) },
          ]}
        />
        <p>
          {categorie === "PRATIQUE"
            ? PRATIQUE_SANS_ACCORD
            : "Il part seulement aux personnes qui acceptent de recevoir les informations."}
        </p>
        <Modifier etape={1}>Modifier le canal</Modifier>
      </section>

      <section className={styles.pile}>
        <Titre niveau={3}>Ce qu’il dit</Titre>
        {controle?.apercu ? (
          <MessageRendu
            nom={controle.apercu.destinataire.nomAffiche}
            rendu={controle.apercu.rendu}
          />
        ) : (
          <div className={styles.rendu}>
            <div>
              {campagne.objet ? <p className={styles.objet}>{campagne.objet}</p> : null}
              <p className={styles.texte}>{campagne.corps}</p>
            </div>
          </div>
        )}
        <Modifier etape={3}>Modifier le message</Modifier>
      </section>

      <section className={styles.pile}>
        <Titre niveau={3}>Faire un essai</Titre>
        <Essai campagneId={id} retour={retour}>
          <p>
            {canal === "EMAIL"
              ? "L’essai part vers votre adresse de connexion"
              : "L’essai va au numéro WhatsApp de votre profil"}
            , avec des valeurs d’exemple. Vous seul le recevez.
          </p>
          {canal === "WHATSAPP" ? (
            <p>
              <Link href={CHEMINS_PROFILS.monProfil}>Vérifier mon numéro</Link>
            </p>
          ) : null}
        </Essai>
      </section>

      <section className={styles.pile} aria-labelledby="envoi">
        <Titre niveau={3} id="envoi">
          Envoyer
        </Titre>
        {bloquants.length > 0 || !controle ? (
          <Bandeau titre="Ce message ne peut pas encore partir">
            {bloquants.map((phrase) => (
              <p key={phrase}>{neutraliser(phrase)}</p>
            ))}
          </Bandeau>
        ) : (
          <>
            <p>
              {destinataires}. {neutraliser(phraseCible(cible))}.
            </p>
            {encore}
            <div className={styles.commandes}>
              <ConfirmationAction
                // Un brouillon modifié repart d’une confirmation fermée et sans erreur.
                key={`maintenant-${controle.empreinte}-${controle.contexte}`}
                ancre="envoyer"
                groupe="envoi"
                libelle={lien ? "Préparer les liens" : "Envoyer maintenant"}
                precision={`${lien ? "pour" : "à"} ${destinataires}`}
                action={soumettreLancement}
                retour={retour}
                champs={{ ...champs, moment: "maintenant" }}
                envoyer={
                  lien
                    ? `Préparer ${accorder(nombre, "lien")}`
                    : `Envoyer à ${destinataires}`
                }
                enCours="Envoi en cours…"
              >
                <Phrases phrases={phrasesConfirmation(campagne, nombre, "maintenant")}>
                  {encore}
                </Phrases>
              </ConfirmationAction>
              <ConfirmationAction
                key={`planifie-${controle.empreinte}-${controle.contexte}`}
                ancre="planifier"
                groupe="envoi"
                libelle="Planifier"
                precision={`l’envoi à ${destinataires}`}
                couleurLibelle="lilas"
                action={soumettreLancement}
                retour={retour}
                champs={{ ...champs, moment: "planifie" }}
                saisies={[
                  { nom: "jour", label: "Jour", type: "date", required: true },
                  {
                    nom: "heure",
                    label: "Heure",
                    aide: "À l’heure de Daloa.",
                    type: "time",
                    required: true,
                  },
                ]}
                envoyer={`Planifier pour ${destinataires}`}
                enCours="Planification…"
              >
                <Phrases phrases={phrasesConfirmation(campagne, nombre, "planifie")}>
                  {encore}
                </Phrases>
              </ConfirmationAction>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
