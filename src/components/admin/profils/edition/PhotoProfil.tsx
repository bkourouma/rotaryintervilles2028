"use client";

import {
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { MessageChamp } from "@/components/ui/MessageChamp";
import { espacer } from "@/components/ui/Texte.typo";

import { Portrait } from "../commun/Portrait";
import { confirmerPhoto, retirerPhoto } from "./actions";
import { type Avertissement, refusPhoto, TYPES_PHOTO } from "./affichage";
import { pageEdition, relaisPhoto, routePhoto } from "./chemins";
import styles from "./Edition.module.css";

interface PropsPhotoProfil {
  compteId?: string;
  photoId: string | null;
  nom: string;
  estPublic: boolean;
  avertissement: Avertissement | null;
}

type Reponse = { ok: true; photoId: string } | { ok: false; erreurs: Record<string, string[]> };

const PANNE = "L’envoi a été interrompu. Vérifiez votre connexion, puis réessayez.";
const sansAbonnement = () => () => {};

export function PhotoProfil({ compteId, photoId, nom, estPublic, avertissement }: PropsPhotoProfil) {
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  const bandeau = useRef<HTMLDivElement>(null);
  // La prise de vue directe n’existe qu’avec JavaScript : rien à montrer au premier rendu.
  const monte = useSyncExternalStore(sansAbonnement, () => true, () => false);
  const [apercu, setApercu] = useState<string | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<string[] | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmation, confirmerEnTransition] = useTransition();
  const attente = envoi || confirmation;

  useEffect(() => {
    if (erreurs) bandeau.current?.focus();
  }, [erreurs]);
  useEffect(() => () => void (apercu && URL.revokeObjectURL(apercu)), [apercu]);

  function choisir(fichier: File | undefined) {
    const motif = fichier ? refusPhoto(fichier) : null;
    setRefus(motif);
    setErreurs(null);
    setApercu(fichier && !motif ? URL.createObjectURL(fichier) : null);
  }

  async function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (attente) return;
    const formulaire = evenement.currentTarget;
    const fichier = champ.current?.files?.[0];
    const motif = fichier ? refusPhoto(fichier) : "Choisissez une photo.";
    if (motif) {
      setRefus(motif);
      setErreurs([motif]);
      return;
    }
    setErreurs(null);
    setEnvoi(true);
    let reponse: Reponse | null = null;
    try {
      const recu = await fetch(routePhoto(compteId), {
        method: "POST",
        body: new FormData(formulaire),
      });
      reponse = (await recu.json()) as Reponse;
    } catch {
      // Réseau coupé ou réponse illisible : le fichier choisi reste dans le champ.
    }
    if (reponse?.ok) {
      const envoyee = reponse.photoId;
      formulaire.reset();
      setApercu(null);
      // En transition : la redirection de l’action est appliquée avec son annonce.
      confirmerEnTransition(() => confirmerPhoto(compteId, envoyee));
    } else {
      setErreurs(reponse ? Object.values(reponse.erreurs).flat().map(apostrophes) : [PANNE]);
    }
    setEnvoi(false);
  }

  return (
    <div className={styles.photo}>
      <div className={styles.portraits}>
        <figure>
          <Portrait photoId={photoId} nom={nom} largeur={120} />
          <figcaption>{photoId ? "Photo actuelle" : "Aucune photo"}</figcaption>
        </figure>
        {apercu ? (
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element -- image locale, pas encore envoyée */}
            <img src={apercu} alt="Photo choisie" width={120} height={120} className={styles.choisie} />
            <figcaption>Photo choisie</figcaption>
          </figure>
        ) : null}
      </div>

      <form
        action={relaisPhoto(compteId)}
        method="post"
        encType="multipart/form-data"
        onSubmit={soumettre}
        className={styles.envoi}
        aria-busy={attente || undefined}
      >
        {erreurs ? (
          <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="La photo n’a pas été envoyée">
            {erreurs.map((message) => (
              <p key={message}>{espacer(message)}</p>
            ))}
          </Bandeau>
        ) : null}
        <div className={styles.fichier}>
          <label htmlFor={id}>{photoId ? "Remplacer la photo" : "Choisir une photo"}</label>
          <MessageChamp id={`${id}-aide`}>
            JPEG, PNG ou WebP, 8 Mo au plus. Elle est recadrée au carré, au centre.
          </MessageChamp>
          <input
            ref={champ}
            id={id}
            name="fichier"
            type="file"
            required
            accept={TYPES_PHOTO.join(",")}
            aria-describedby={refus ? `${id}-aide ${id}-erreur` : `${id}-aide`}
            aria-invalid={refus ? true : undefined}
            onChange={(evenement) => choisir(evenement.currentTarget.files?.[0])}
          />
          {refus ? (
            <MessageChamp type="erreur" id={`${id}-erreur`}>
              {refus}
            </MessageChamp>
          ) : null}
          {monte ? (
            <label className={styles.camera}>
              Prendre une photo
              {/* Sans `name` : la prise de vue est reportée dans le champ ci-dessus. */}
              <input
                type="file"
                accept="image/jpeg"
                capture="user"
                className="lecteur-seul"
                onChange={(evenement) => {
                  const pris = evenement.currentTarget.files;
                  if (!pris?.length || !champ.current) return;
                  champ.current.files = pris;
                  choisir(pris[0]);
                }}
              />
            </label>
          ) : null}
        </div>
        {avertissement ? (
          <div className={styles.avertissement} role="note">
            <p className={styles.titreAvertissement}>{espacer(avertissement.titre)}</p>
            <p>{espacer(avertissement.texte)}</p>
          </div>
        ) : null}
        {attente ? <p role="status">Envoi de la photo…</p> : null}
        <Capsule type="submit" couleur="terre" icone="coche" disabled={attente} className={styles.envoyer}>
          {attente ? "Envoi en cours" : "Envoyer la photo"}
        </Capsule>
      </form>

      {photoId ? (
        <div className={styles.commandes}>
          <ConfirmationAction
            ancre="retirer-photo"
            libelle="Retirer la photo"
            precision={`de ${nom}`}
            couleurLibelle="lilas"
            action={retirerPhoto}
            retour={pageEdition(compteId)}
            champs={compteId ? { compteId } : {}}
            envoyer="Confirmer le retrait"
            enCours="Retrait…"
            couleur="corail"
            icone="croix"
          >
            <p>
              La photo est effacée.
              {estPublic ? " Le profil disparaît aussitôt de la page « Comité »." : ""}
              {" Les copies déjà en cache peuvent rester 7 jours au plus."}
            </p>
          </ConfirmationAction>
        </div>
      ) : null}
    </div>
  );
}
