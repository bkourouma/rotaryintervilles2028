"use client";

import { type MouseEvent, useRef, useState } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Titre } from "@/components/ui/Titre";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import { formatNombre } from "@/lib/format";
import type {
  CanalMessage,
  CategorieMessage,
  ModeWhatsApp,
  TypeCible,
} from "@/server/communication/constantes";
import type { Modele } from "@/server/communication/modeles/service";
import {
  LONGUEUR_MAX_CORPS,
  LONGUEUR_MAX_OBJET,
} from "@/server/communication/validation/modeles";
import { cibleAudienceSchema } from "@/server/communication/validation/audiences";

import { accorder, apostrophes, neutraliser } from "../../format";
import { nomCanal, nomCategorie } from "../envois/affichage";
import { phraseCible, PRATIQUE_SANS_ACCORD } from "./affichage";
import { Audience } from "./Audience";
import { erreurDe } from "./champs";
import { ANCRES, type EtatParcours } from "./etat";
import { nomVariable, remarques, variablesProposees, variablesSansValeur } from "./message";
import { MessageRendu } from "./MessageRendu";
import styles from "./Nouveau.module.css";
import { cibleDeSaisie, premier } from "./saisie";

export type ModelePropose = Pick<
  Modele,
  "id" | "nom" | "canal" | "categorie" | "objet" | "corps"
>;

const ID_COMPTEUR = "etape-compteur";

interface PropsEtapeMessage {
  etat: EtatParcours;
  modeles: readonly ModelePropose[];
  attente: boolean;
}

export function EtapeMessage({ etat, modeles, attente }: PropsEtapeMessage) {
  const { saisie, erreurs, audience, apercu } = etat;
  const canal = premier(saisie, "canal") as CanalMessage;
  const categorie = premier(saisie, "categorie") as CategorieMessage;
  const type = premier(saisie, "type") as TypeCible;
  const statuts = saisie[type === "CLUBS" ? "clubs-statuts" : "inscrits-statuts"];
  const zone = useRef<HTMLTextAreaElement>(null);
  const [objet, setObjet] = useState(premier(saisie, "objet") ?? "");
  const [corps, setCorps] = useState(premier(saisie, "corps") ?? "");
  const [perime, setPerime] = useState(false);

  const email = canal === "EMAIL";
  const utilisables = modeles.filter(
    (modele) =>
      modele.canal === canal &&
      variablesSansValeur(`${modele.objet ?? ""}\n${modele.corps}`, type).length === 0,
  );
  const dites = remarques(email ? `${objet}\n${corps}` : corps, type, statuts);

  /** Au curseur ; sans JavaScript, le bouton envoie le formulaire et le serveur l’ajoute à la fin. */
  function inserer(evenement: MouseEvent, variable: string) {
    const champ = zone.current;
    if (!champ) return;
    evenement.preventDefault();
    champ.setRangeText(`{{${variable}}}`, champ.selectionStart, champ.selectionEnd, "end");
    setCorps(champ.value);
    setPerime(true);
    champ.focus();
  }

  const choixModele =
    utilisables.length > 0 ? (
      <div className={styles.champs}>
        <ListeDeroulante
          name="modele"
          label="Modèle"
          aide="Il remplace l’objet et le texte ci-dessous, et peut limiter les destinataires."
          options={utilisables.map((modele) => ({
            valeur: modele.id,
            libelle: `${apostrophes(modele.nom)} · ${nomCategorie(modele.categorie)}`,
          }))}
          erreur={erreurDe(erreurs, "modele")}
        />
        <Capsule
          type="submit"
          name="intention"
          value="modele"
          couleur="lilas"
          taille="s"
          disabled={attente}
        >
          Reprendre ce modèle
        </Capsule>
      </div>
    ) : null;

  const cible = cibleAudienceSchema.safeParse(cibleDeSaisie(saisie));

  return (
    <>
      <div className={styles.rappel}>
        <p>
          {nomCanal({ canal, modeWhatsApp: (premier(saisie, "mode") as ModeWhatsApp) ?? null })} ·{" "}
          {nomCategorie(categorie)}
          {audience
            ? ` · ${accorder(audience.nombreDestinataires, "destinataire")}`
            : null}
        </p>
        {cible.success ? <p>{neutraliser(phraseCible(cible.data))}.</p> : null}
        {categorie === "PRATIQUE" ? <p>{PRATIQUE_SANS_ACCORD}</p> : null}
      </div>

      {/* Un texte déjà écrit ne se remplace pas d’un geste : le choix du modèle est alors replié. */}
      {choixModele && premier(saisie, "corps") ? (
        <details className={styles.depliant} open={erreurs?.modele ? true : undefined}>
          <summary>Repartir d’un modèle</summary>
          {choixModele}
        </details>
      ) : (
        choixModele
      )}

      <div className={styles.champs} onChange={() => setPerime(true)}>
        {email ? (
          <Champ
            name="objet"
            label="Objet"
            required
            maxLength={LONGUEUR_MAX_OBJET}
            autoComplete="off"
            defaultValue={objet}
            onChange={(evenement) => setObjet(evenement.target.value)}
            erreur={erreurDe(erreurs, "objet")}
          />
        ) : null}
        <ZoneTexte
          ref={zone}
          id={ANCRES.corps}
          name="corps"
          label="Message"
          required
          rows={12}
          maxLength={LONGUEUR_MAX_CORPS}
          defaultValue={corps}
          onChange={(evenement) => setCorps(evenement.target.value)}
          aria-describedby={email ? undefined : ID_COMPTEUR}
          erreur={erreurDe(erreurs, "corps")}
        />
        {email ? null : (
          <p id={ID_COMPTEUR}>
            {formatNombre(corps.length)}&nbsp;{corps.length < 2 ? "caractère" : "caractères"} sur{" "}
            {formatNombre(LONGUEUR_MAX_CORPS)}. Sur WhatsApp, un message court se lit mieux.
          </p>
        )}
      </div>

      <fieldset className={styles.variables}>
        <legend>Insérer une donnée de la personne</legend>
        <div>
          {variablesProposees(type, categorie).map((variable) => (
            <button
              key={variable}
              type="submit"
              name="intention"
              value={`inserer:${variable}`}
              className={styles.variable}
              disabled={attente}
              onClick={(evenement) => inserer(evenement, variable)}
            >
              {nomVariable(variable)}
            </button>
          ))}
        </div>
      </fieldset>
      {categorie === "INFORMATION" ? (
        <p>Le lien de désabonnement s’ajoute seul à la fin s’il ne figure pas dans le texte.</p>
      ) : null}
      {dites.length > 0 ? (
        <ul className={styles.avis}>
          {dites.map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      ) : null}

      <div className={styles.champs}>
        <Champ
          name="nom"
          label="Nom de l’envoi"
          aide={`Facultatif, vu du comité seulement. À défaut : ${email ? "l’objet" : "la date"}.`}
          maxLength={120}
          autoComplete="off"
          defaultValue={premier(saisie, "nom")}
          erreur={erreurDe(erreurs, "nom")}
        />
        {canal === "WHATSAPP" && premier(saisie, "mode") === "API" ? (
          <>
            <p>
              En envoi automatique, seul le texte approuvé par Meta part&nbsp;: le message ci-dessus
              doit lui correspondre mot pour mot.
            </p>
            <Champ
              name="metaNom"
              label="Nom du modèle approuvé par Meta"
              autoComplete="off"
              autoCapitalize="none"
              defaultValue={premier(saisie, "metaNom")}
              erreur={erreurDe(erreurs, "metaNom")}
            />
            <Champ
              name="metaLangue"
              label="Langue du modèle"
              aide="Par exemple « fr »."
              autoComplete="off"
              autoCapitalize="none"
              defaultValue={premier(saisie, "metaLangue")}
              erreur={erreurDe(erreurs, "metaLangue")}
            />
          </>
        ) : null}
        {audience && audience.echantillon.length > 1 ? (
          <ListeDeroulante
            name="destinataire"
            label="Voir le message pour"
            invite={null}
            options={audience.echantillon.map(({ cle, nomAffiche }) => ({
              valeur: cle,
              libelle: nomAffiche,
            }))}
            defaultValue={apercu?.destinataire.cle}
            erreur={erreurDe(erreurs, "destinataire")}
          />
        ) : null}
      </div>
      <Capsule
        type="submit"
        name="intention"
        value="apercu"
        couleur="lilas"
        disabled={attente}
      >
        {attente ? "Un instant…" : "Voir l’aperçu"}
      </Capsule>

      {apercu && audience ? (
        perime ? (
          <p role="status" className={styles.avis}>
            Le message a changé&nbsp;: affichez de nouveau l’aperçu.
          </p>
        ) : (
          <section className={styles.resultat} aria-labelledby={ANCRES.apercu}>
            <Titre niveau={3} id={ANCRES.apercu} tabIndex={-1}>
              Aperçu
            </Titre>
            <MessageRendu nom={apercu.destinataire.nomAffiche} rendu={apercu.rendu} />
            {!email && apercu.rendu.ok ? (
              <p>Longueur une fois rempli&nbsp;: {accorder(apercu.rendu.texte.length, "caractère")}.</p>
            ) : null}
            <Audience audience={audience} canal={canal} categorie={categorie} />
          </section>
        )
      ) : null}

      <Capsule type="submit" name="intention" value="continuer" couleur="jaune" disabled={attente}>
        {attente ? "Un instant…" : "Enregistrer et vérifier"}
      </Capsule>
      <Capsule
        type="submit"
        name="intention"
        value="aller:2"
        couleur="lilas"
        taille="s"
        icone="retour"
        disabled={attente}
      >
        Revenir aux destinataires
      </Capsule>
    </>
  );
}
