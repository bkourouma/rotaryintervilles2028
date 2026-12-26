"use client";

import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { MessageChamp } from "@/components/ui/MessageChamp";
import { espacer } from "@/components/ui/Texte.typo";
import { ACCEPT_FICHIER } from "@/server/projet/stockage/types";

import styles from "./EnvoiFichier.module.css";
import {
  CONSEIL_FORMATS,
  refusDeType,
  refusFichier,
  tailleEnMo,
  TYPES_ANNONCES,
} from "./fichiers";

interface PropsEnvoiFichier {
  /** Route du contrat (`/api/…`), utilisée avec JavaScript. */
  route: string;
  /** Route de l’écran (`relayer`), cible du formulaire sans JavaScript. */
  relais: string;
  tailleMax: number;
  /** Action serveur : vérifie l’envoi, l’annonce et redirige. */
  confirmer: (id: string) => Promise<void>;
  envoyer: string;
  libelleFichier?: string;
  /** Faux : le formulaire peut partir sans fichier (jamais le cas des routes actuelles). */
  requis?: boolean;
  /** Noms lisibles des champs, pour les messages du moteur (`{ titre: "Titre" }`). */
  libelles?: Readonly<Record<string, string>>;
  /** Les autres champs du formulaire, placés avant le fichier. */
  children?: ReactNode;
}

type Reponse =
  { ok: true; id: string } | { ok: false; erreurs: Record<string, string[]> };

const PANNE: Reponse = {
  ok: false,
  erreurs: {
    _global: [
      "L’envoi a été interrompu. Vérifiez votre connexion, puis réessayez.",
    ],
  },
};

/** `XMLHttpRequest` : `fetch` ne dit pas où en est l’envoi. */
function transmettre(
  route: string,
  corps: FormData,
  avancer: (pourcent: number) => void,
): Promise<Reponse> {
  return new Promise((resoudre) => {
    const requete = new XMLHttpRequest();
    requete.open("POST", route);
    requete.responseType = "json";
    requete.upload.onprogress = (evenement) => {
      if (evenement.lengthComputable) {
        avancer(Math.round((evenement.loaded / evenement.total) * 100));
      }
    };
    requete.onload = () =>
      resoudre((requete.response as Reponse | null) ?? PANNE);
    requete.onerror = () => resoudre(PANNE);
    requete.onabort = () => resoudre(PANNE);
    requete.send(corps);
  });
}

/**
 * Formulaire d’envoi d’un fichier : types et limite annoncés, contrôle avant l’envoi,
 * progression, erreurs sur place. Après un refus, la saisie et le fichier choisi restent.
 */
export function EnvoiFichier({
  route,
  relais,
  tailleMax,
  confirmer,
  envoyer,
  libelleFichier = "Fichier",
  requis = true,
  libelles = {},
  children,
}: PropsEnvoiFichier) {
  const id = useId();
  const bandeau = useRef<HTMLDivElement>(null);
  const [progression, setProgression] = useState<number | null>(null);
  const [erreurs, setErreurs] = useState<string[] | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [confirmation, confirmerEnTransition] = useTransition();
  const attente = progression !== null || confirmation;

  useEffect(() => {
    if (erreurs) bandeau.current?.focus();
  }, [erreurs]);

  async function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (attente) return;
    const formulaire = evenement.currentTarget;
    const corps = new FormData(formulaire);
    // Liste masquée pour une autre visibilité : ses cases ne partent pas, le moteur les refuse.
    if (corps.has("visibilite") && corps.get("visibilite") !== "RESTREINT")
      corps.delete("acces");
    const fichier = corps.get("fichier");
    if (fichier instanceof File && fichier.name) {
      const motif = refusFichier(fichier.name, fichier.size, tailleMax);
      if (motif) {
        setRefus(motif);
        setErreurs([`${libelleFichier}\u00A0: ${motif}`]);
        return;
      }
    }
    setRefus(null);
    setErreurs(null);
    setProgression(0);
    const reponse = await transmettre(route, corps, setProgression);
    if (reponse.ok) {
      // Le fichier est parti : le formulaire repart vide, il reste en place si la page
      // d’arrivée est la sienne. En transition, la redirection de l’action est appliquée
      // telle quelle : appelée à part, la page est relue et l’annonce se perd.
      formulaire.reset();
      confirmerEnTransition(() => confirmer(reponse.id));
    } else {
      const messages = Object.entries(reponse.erreurs).flatMap(
        ([champ, liste]) =>
          liste.map((message) =>
            libelles[champ] ? `${libelles[champ]}\u00A0: ${message}` : message,
          ),
      );
      if (refusDeType(reponse.erreurs.fichier)) messages.push(CONSEIL_FORMATS);
      setErreurs(messages.map(apostrophes));
    }
    setProgression(null);
  }

  return (
    <form
      action={relais}
      method="post"
      encType="multipart/form-data"
      onSubmit={soumettre}
      className={styles.formulaire}
      aria-busy={attente || undefined}
    >
      {erreurs ? (
        <Bandeau
          ref={bandeau}
          tabIndex={-1}
          type="erreur"
          titre="L’envoi n’a pas été fait"
        >
          {erreurs.map((message) => (
            <p key={message}>{espacer(message)}</p>
          ))}
        </Bandeau>
      ) : null}
      {children}
      <div className={styles.fichier}>
        <label htmlFor={id}>{libelleFichier}</label>
        <MessageChamp id={`${id}-aide`}>
          {`${TYPES_ANNONCES}. ${tailleEnMo(tailleMax)} au plus.`}
        </MessageChamp>
        <input
          id={id}
          name="fichier"
          type="file"
          required={requis}
          accept={ACCEPT_FICHIER}
          aria-describedby={refus ? `${id}-aide ${id}-erreur` : `${id}-aide`}
          aria-invalid={refus ? true : undefined}
          onChange={(evenement) => {
            const choisi = evenement.currentTarget.files?.[0];
            setRefus(
              choisi ? refusFichier(choisi.name, choisi.size, tailleMax) : null,
            );
          }}
        />
        {refus ? (
          <MessageChamp type="erreur" id={`${id}-erreur`}>
            {refus}
          </MessageChamp>
        ) : null}
      </div>
      {attente ? (
        <div className={styles.progression} role="status">
          <progress
            max={100}
            value={progression ?? 100}
            aria-label="Progression de l’envoi"
          />
          <span>
            {progression !== null && progression < 100
              ? `Envoi\u00A0: ${progression}\u00A0%`
              : "Vérification…"}
          </span>
        </div>
      ) : null}
      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? "Envoi en cours" : envoyer}
      </Capsule>
    </form>
  );
}
