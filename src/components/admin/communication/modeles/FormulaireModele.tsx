"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Titre } from "@/components/ui/Titre";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import {
  CANAUX_MESSAGE,
  CATEGORIES_MESSAGE,
  type CanalMessage,
  type CategorieMessage,
  LIBELLES_CANAL_MESSAGE,
  LIBELLES_CATEGORIE_MESSAGE,
} from "@/server/communication/constantes";
import { VARIABLES_MESSAGE } from "@/server/communication/modeles/variables";
import {
  LONGUEUR_MAX_CORPS,
  LONGUEUR_MAX_OBJET,
} from "@/server/communication/validation/modeles";

import { CHAMP_RETOUR, erreursHorsChamps, ETAT_INITIAL } from "../../etatFormulaire";
import { apostrophes, neutraliser } from "../../format";
import { erreurDe } from "../nouveau/champs";
import { nomVariable, phrasePassages } from "../nouveau/message";
import { MessageRendu } from "../nouveau/MessageRendu";
import { soumettreCreation, soumettreModification } from "./actions";
import {
  aCompleter,
  apercuModele,
  compteur,
  NOM_EXEMPLE,
  type SaisieModele,
} from "./affichage";
import { CHAMPS_MODELE } from "./formulaire";
import styles from "./Modeles.module.css";

interface Props {
  initiale: SaisieModele;
  /** Page qui affiche le formulaire. */
  retour: string;
  /** Modèle modifié ; absent : création. */
  id?: string;
}

const sansAbonnement = () => () => {};

/** Vrai une fois le script chargé : les commandes qui en dépendent n’apparaissent qu’alors. */
const useAvecScript = () =>
  useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

export function FormulaireModele({ initiale, retour, id }: Props) {
  const modification = id !== undefined;
  const [etat, soumettre, attente] = useActionState(
    modification ? soumettreModification : soumettreCreation,
    ETAT_INITIAL,
    modification ? `${retour}#modifier` : retour,
  );
  // Après un refus, les saisies reviennent du serveur.
  const depart = { ...initiale, ...(etat.valeurs as Partial<SaisieModele> | undefined) };
  const [canal, setCanal] = useState<CanalMessage>(depart.canal);
  const [categorie, setCategorie] = useState<CategorieMessage>(depart.categorie);
  const [objet, setObjet] = useState(depart.objet);
  const [corps, setCorps] = useState(depart.corps);
  const zone = useRef<HTMLTextAreaElement>(null);
  const bandeau = useRef<HTMLDivElement>(null);
  const avecScript = useAvecScript();

  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  const email = canal === "EMAIL";
  // Sans script, le choix du canal ne masque rien : le moteur ignore les champs sans objet.
  const montrerEmail = !avecScript || email;
  const montrerWhatsApp = !avecScript || !email;
  const passages = aCompleter({ canal, objet, corps });
  const variables = VARIABLES_MESSAGE.filter(
    (variable) => variable !== "lienDesabonnement" || categorie === "INFORMATION",
  );

  function inserer(variable: string) {
    const champ = zone.current;
    if (!champ) return;
    champ.setRangeText(`{{${variable}}}`, champ.selectionStart, champ.selectionEnd, "end");
    setCorps(champ.value);
    champ.focus();
  }

  const formulaire = (
    <form action={soumettre} className={styles.formulaire} aria-busy={attente || undefined}>
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      {modification ? <input type="hidden" name="id" value={id} /> : null}
      {etat.erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="Le modèle n’est pas enregistré">
          {erreursHorsChamps(etat, CHAMPS_MODELE).length > 0
            ? erreursHorsChamps(etat, CHAMPS_MODELE).map((message) => (
                <p key={message}>{neutraliser(message)}</p>
              ))
            : "Corrigez le champ signalé ci-dessous, puis recommencez."}
        </Bandeau>
      ) : null}
      <Champ
        name="nom"
        label="Nom du modèle"
        aide="Vu du comité seulement."
        required
        minLength={2}
        maxLength={100}
        autoComplete="off"
        defaultValue={depart.nom}
        erreur={erreurDe(etat.erreurs, "nom")}
      />
      <ListeDeroulante
        name="canal"
        label="Canal"
        invite={null}
        defaultValue={depart.canal}
        onChange={(e) => setCanal(e.target.value as CanalMessage)}
        options={CANAUX_MESSAGE.map((valeur) => ({
          valeur,
          libelle: LIBELLES_CANAL_MESSAGE[valeur],
        }))}
        erreur={erreurDe(etat.erreurs, "canal")}
      />
      <ListeDeroulante
        name="categorie"
        label="Catégorie"
        invite={null}
        aide="Un message pratique part sans accord et malgré un désabonnement. Un message d’information ne part qu’avec l’accord de la personne."
        defaultValue={depart.categorie}
        onChange={(e) => setCategorie(e.target.value as CategorieMessage)}
        options={CATEGORIES_MESSAGE.map((valeur) => ({
          valeur,
          libelle: apostrophes(LIBELLES_CATEGORIE_MESSAGE[valeur]),
        }))}
        erreur={erreurDe(etat.erreurs, "categorie")}
      />
      <div hidden={!montrerEmail}>
        <Champ
          name="objet"
          label="Objet"
          aide={`Pour un e-mail seulement. ${compteur(objet.length, LONGUEUR_MAX_OBJET)}.`}
          required={avecScript && email}
          maxLength={LONGUEUR_MAX_OBJET}
          autoComplete="off"
          defaultValue={depart.objet}
          onChange={(e) => setObjet(e.target.value)}
          erreur={erreurDe(etat.erreurs, "objet")}
        />
      </div>
      <ZoneTexte
        ref={zone}
        name="corps"
        label="Message"
        aide={`${compteur(corps.length, LONGUEUR_MAX_CORPS)}.${
          email ? "" : " Sur WhatsApp, un message court se lit mieux."
        }`}
        required
        rows={12}
        maxLength={LONGUEUR_MAX_CORPS}
        defaultValue={depart.corps}
        onChange={(e) => setCorps(e.target.value)}
        erreur={erreurDe(etat.erreurs, "corps")}
      />

      <fieldset className={styles.variables}>
        <legend>Données de la personne</legend>
        {avecScript ? (
          <div>
            {variables.map((variable) => (
              <button
                key={variable}
                type="button"
                className={styles.variable}
                onClick={() => inserer(variable)}
              >
                <span className="lecteur-seul">Insérer </span>
                {nomVariable(variable)}
              </button>
            ))}
          </div>
        ) : (
          <>
            <p>Recopiez dans le texte la variable voulue, accolades comprises.</p>
            <ul role="list">
              {VARIABLES_MESSAGE.map((variable) => (
                <li key={variable}>
                  <code>{`{{${variable}}}`}</code> {nomVariable(variable)}
                </li>
              ))}
            </ul>
          </>
        )}
      </fieldset>
      {categorie === "INFORMATION" ? (
        <p>Le lien de désabonnement s’ajoute seul à la fin s’il ne figure pas dans le texte.</p>
      ) : null}
      {passages.length > 0 ? (
        <p className={styles.avis}>{phrasePassages(passages)}</p>
      ) : null}

      <div hidden={!montrerWhatsApp}>
        <details
          className={styles.depliant}
          open={
            depart.modeleMetaNom ||
            etat.erreurs?.modeleMetaNom ||
            etat.erreurs?.modeleMetaLangue
              ? true
              : undefined
          }
        >
          <summary>Modèle approuvé par Meta (envoi automatique WhatsApp)</summary>
          <div className={styles.formulaire}>
            <p>Facultatif. Remplissez les deux champs, ou aucun.</p>
            <Champ
              name="modeleMetaNom"
              label="Nom du modèle chez Meta"
              autoComplete="off"
              autoCapitalize="none"
              defaultValue={depart.modeleMetaNom}
              erreur={erreurDe(etat.erreurs, "modeleMetaNom")}
            />
            <Champ
              name="modeleMetaLangue"
              label="Langue du modèle"
              aide="Par exemple « fr »."
              autoComplete="off"
              autoCapitalize="none"
              defaultValue={depart.modeleMetaLangue}
              erreur={erreurDe(etat.erreurs, "modeleMetaLangue")}
            />
          </div>
        </details>
      </div>

      {corps.trim() ? (
        <section className={styles.apercu} aria-label="Aperçu de votre texte">
          <Titre niveau={modification ? 3 : 2} taille="s">
            Aperçu de votre texte
          </Titre>
          <p>Avec des valeurs d’exemple, toutes fictives.</p>
          <MessageRendu
            nom={NOM_EXEMPLE}
            rendu={apercuModele({ canal, categorie, objet, corps })}
          />
        </section>
      ) : null}

      <Capsule type="submit" couleur="terre" icone="coche" disabled={attente}>
        {attente
          ? "Enregistrement…"
          : modification
            ? "Enregistrer les modifications"
            : "Créer le modèle"}
      </Capsule>
    </form>
  );

  if (!modification) return formulaire;
  return (
    <details id="modifier" className={styles.depliant} open={etat.erreurs ? true : undefined}>
      <summary>Modifier ce modèle</summary>
      {formulaire}
    </details>
  );
}
