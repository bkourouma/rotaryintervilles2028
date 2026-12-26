"use client";

import Link from "next/link";
import {
  type FormEvent,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import {
  type ActionFormulaire,
  ETAT_INITIAL,
} from "@/components/admin/etatFormulaire";
import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { MessageChamp } from "@/components/ui/MessageChamp";
import { espacer } from "@/components/ui/Texte.typo";
import {
  ACCEPT_FICHIER,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/server/projet/stockage/types";

import {
  CONSEIL_FORMATS,
  refusDeType,
  refusFichier,
  tailleEnMo,
  TYPES_ANNONCES,
} from "../../documents/partage/fichiers";
import styles from "./depenses.module.css";

export interface GroupeLignes {
  nom: string;
  lignes: readonly { id: string; libelle: string }[];
}

export interface ValeursDepense {
  ligneId: string;
  libelle: string;
  montantFcfa: string;
  date: string;
  beneficiaire: string;
}

interface PropsSaisieDepense {
  action: ActionFormulaire;
  /** Page du formulaire : permalien sans JavaScript. */
  retour: string;
  lignes: readonly GroupeLignes[];
  valeurs: ValeursDepense;
  envoyer: string;
  /** Présent en modification. */
  depenseId?: string;
  /** Présents en saisie : permettent d’envoyer un justificatif dans la foulée. */
  creer?: (
    formulaire: FormData,
  ) => Promise<{ id: string } | { erreurs: Record<string, string[]> }>;
  confirmer?: (depenseId: string, pieceId: string) => Promise<void>;
}

type Reponse =
  { ok: true; id: string } | { ok: false; erreurs: Record<string, string[]> };

const PANNE =
  "L’envoi a été interrompu. Vérifiez votre connexion, puis réessayez.";
const sansAbonnement = () => () => {};

/** `XMLHttpRequest` : `fetch` ne dit pas où en est l’envoi. */
function transmettre(
  depenseId: string,
  fichier: File,
  avancer: (pourcent: number) => void,
): Promise<Reponse> {
  const panne: Reponse = { ok: false, erreurs: { _global: [PANNE] } };
  return new Promise((resoudre) => {
    const corps = new FormData();
    corps.set("fichier", fichier);
    const requete = new XMLHttpRequest();
    requete.open(
      "POST",
      `/api/projet/pieces-jointes?depenseId=${encodeURIComponent(depenseId)}`,
    );
    requete.responseType = "json";
    requete.upload.onprogress = (evenement) => {
      if (evenement.lengthComputable) {
        avancer(Math.round((evenement.loaded / evenement.total) * 100));
      }
    };
    requete.onload = () =>
      resoudre((requete.response as Reponse | null) ?? panne);
    requete.onerror = () => resoudre(panne);
    requete.onabort = () => resoudre(panne);
    requete.send(corps);
  });
}

export function SaisieDepense({
  action,
  retour,
  lignes,
  valeurs,
  envoyer,
  depenseId,
  creer,
  confirmer,
}: PropsSaisieDepense) {
  const [etat, soumettre, attente] = useActionState(
    action,
    ETAT_INITIAL,
    retour,
  );
  // Le champ de fichier n’existe qu’avec JavaScript : sans lui, il s’ajoute sur la fiche.
  const enrichi = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const bandeau = useRef<HTMLDivElement>(null);
  const verrou = useRef(false);
  const [creee, setCreee] = useState<string | null>(null);
  const [erreursLocales, setErreurs] = useState<Record<
    string,
    string[]
  > | null>(null);
  const [progression, setProgression] = useState<number | null>(null);
  const [occupe, setOccupe] = useState(false);
  // Refus dès le choix du fichier : signalé sur place, sans déplacer le focus.
  const [refusChoisi, setRefusChoisi] = useState<string | null>(null);

  const erreurs = erreursLocales ?? etat.erreurs;
  const [confirmation, confirmerEnTransition] = useTransition();
  const enCours = attente || occupe || confirmation;
  const lues = etat.valeurs ?? {};
  const valeur = (champ: keyof ValeursDepense) => lues[champ] ?? valeurs[champ];
  const erreur = (champ: string) => {
    const messages = erreurs?.[champ];
    return messages ? apostrophes(messages.join(" ")) : undefined;
  };
  const generales = Object.entries(erreurs ?? {})
    .filter(([champ]) => !(champ in valeurs) && champ !== "fichier")
    .flatMap(([, messages]) => messages.map(apostrophes));

  const erreurFichier = refusChoisi ?? erreur("fichier");

  useEffect(() => {
    if (erreursLocales || etat.erreurs) bandeau.current?.focus();
  }, [erreursLocales, etat]);

  async function envoyerAvecFichier(formulaire: FormData, fichier: File) {
    let id = creee;
    if (!id) {
      // Le fichier part par sa route : une action serveur est limitée à 1 Mo.
      formulaire.delete("fichier");
      const reponse = await creer!(formulaire);
      if ("erreurs" in reponse) {
        setErreurs(reponse.erreurs);
        return;
      }
      id = reponse.id;
      setCreee(id);
    }
    setProgression(0);
    const envoi = await transmettre(id, fichier, setProgression);
    if (envoi.ok) {
      // En transition, la redirection de l’action est appliquée telle quelle : appelée à part,
      // la page d’arrivée est relue et l’annonce se perd.
      const depense = id;
      confirmerEnTransition(() => confirmer!(depense, envoi.id));
    } else {
      const messages = Object.values(envoi.erreurs).flat();
      if (refusDeType(envoi.erreurs.fichier)) messages.push(CONSEIL_FORMATS);
      setErreurs({ _global: messages });
      setProgression(null);
    }
  }

  async function intercepter(evenement: FormEvent<HTMLFormElement>) {
    if (!creer) return;
    const formulaire = new FormData(evenement.currentTarget);
    const choisi = formulaire.get("fichier");
    const fichier = choisi instanceof File && choisi.name ? choisi : null;
    // Sans fichier : la saisie ordinaire suit son cours.
    if (!fichier && !creee) {
      setErreurs(null);
      return;
    }
    evenement.preventDefault();
    if (verrou.current) return;
    const refus = fichier
      ? refusFichier(fichier.name, fichier.size, TAILLE_MAX_PIECE_JOINTE)
      : "Choisissez le justificatif à envoyer.";
    if (!fichier || refus) {
      setErreurs({ fichier: [refus!] });
      return;
    }
    setRefusChoisi(null);
    verrou.current = true;
    setOccupe(true);
    setErreurs(null);
    try {
      await envoyerAvecFichier(formulaire, fichier);
    } finally {
      verrou.current = false;
      setOccupe(false);
    }
  }

  return (
    <form
      action={soumettre}
      onSubmit={intercepter}
      className={styles.formulaire}
      aria-busy={enCours || undefined}
    >
      {depenseId ? (
        <input type="hidden" name="depenseId" value={depenseId} />
      ) : null}
      {creee ? (
        <Bandeau type="information" titre="La dépense est enregistrée">
          {espacer(
            "Il ne reste que le justificatif. Réessayez ici, sans ressaisir la dépense, ou ajoutez-le plus tard depuis sa fiche.",
          )}{" "}
          <Link
            href={`${retour.replace(/\/nouvelle$/, "")}/${creee}`}
            className={styles.lien}
          >
            Voir la fiche de la dépense
          </Link>
        </Bandeau>
      ) : null}
      {erreurs ? (
        <Bandeau
          ref={bandeau}
          tabIndex={-1}
          type="erreur"
          titre={
            creee
              ? "Le justificatif n’a pas été envoyé"
              : "La dépense n’a pas été enregistrée"
          }
        >
          {generales.length > 0
            ? generales.map((message) => (
                <p key={message}>{espacer(message)}</p>
              ))
            : "Corrigez le champ signalé ci-dessous, puis recommencez."}
        </Bandeau>
      ) : null}
      <fieldset className={styles.champs} disabled={creee !== null}>
        <legend className="lecteur-seul">La dépense</legend>
        <ListeDeroulante
          label="Ligne de budget"
          name="ligneId"
          required
          defaultValue={valeur("ligneId")}
          erreur={erreur("ligneId")}
        >
          {lignes.map((groupe) => (
            <optgroup key={groupe.nom} label={groupe.nom}>
              {groupe.lignes.map(({ id, libelle }) => (
                <option key={id} value={id}>
                  {libelle}
                </option>
              ))}
            </optgroup>
          ))}
        </ListeDeroulante>
        <Champ
          label="Libellé"
          name="libelle"
          required
          minLength={2}
          maxLength={150}
          defaultValue={valeur("libelle")}
          erreur={erreur("libelle")}
        />
        <Champ
          label="Montant en FCFA"
          name="montantFcfa"
          required
          inputMode="numeric"
          autoComplete="off"
          aide="Nombre entier, sans décimale."
          defaultValue={valeur("montantFcfa")}
          erreur={erreur("montantFcfa")}
        />
        <Champ
          label="Date de la dépense"
          name="date"
          type="date"
          required
          min="2020-01-01"
          max="2040-12-31"
          defaultValue={valeur("date")}
          erreur={erreur("date")}
        />
        <Champ
          label="Bénéficiaire (facultatif)"
          name="beneficiaire"
          maxLength={150}
          autoComplete="off"
          defaultValue={valeur("beneficiaire")}
          erreur={erreur("beneficiaire")}
        />
      </fieldset>

      {creer ? (
        enrichi ? (
          <div className={styles.champFichier}>
            <label htmlFor="justificatif">Justificatif (facultatif)</label>
            <MessageChamp id="justificatif-aide">
              {`${TYPES_ANNONCES}. ${tailleEnMo(TAILLE_MAX_PIECE_JOINTE)} au plus.`}
            </MessageChamp>
            <input
              id="justificatif"
              name="fichier"
              type="file"
              accept={ACCEPT_FICHIER}
              aria-describedby={
                erreurFichier
                  ? "justificatif-aide justificatif-erreur"
                  : "justificatif-aide"
              }
              aria-invalid={erreurFichier ? true : undefined}
              onChange={(evenement) => {
                const choisi = evenement.currentTarget.files?.[0];
                setErreurs(null);
                setRefusChoisi(
                  choisi
                    ? refusFichier(
                        choisi.name,
                        choisi.size,
                        TAILLE_MAX_PIECE_JOINTE,
                      )
                    : null,
                );
              }}
            />
            {erreurFichier ? (
              <MessageChamp type="erreur" id="justificatif-erreur">
                {erreurFichier}
              </MessageChamp>
            ) : null}
          </div>
        ) : (
          <p>Le justificatif s’ajoute ensuite, sur la fiche de la dépense.</p>
        )
      ) : null}

      {progression !== null ? (
        <div className={styles.progression} role="status">
          <progress
            max={100}
            value={progression}
            aria-label="Progression de l’envoi"
          />
          <span>
            {progression < 100
              ? `Envoi\u00A0: ${progression}\u00A0%`
              : "Vérification…"}
          </span>
        </div>
      ) : null}

      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={enCours}
        className={styles.envoyer}
      >
        {enCours ? "Enregistrement…" : creee ? "Réessayer l’envoi" : envoyer}
      </Capsule>
    </form>
  );
}
