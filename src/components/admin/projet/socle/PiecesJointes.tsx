"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState, useSyncExternalStore } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import type { PieceVue } from "@/server/projet/pieces-jointes";
import { ACCEPT_FICHIER, libelleTypeFichier } from "@/server/projet/stockage/types";

import { ConfirmationAction } from "../../ConfirmationAction";
import { CONNEXION_EXPIREE } from "../../url";
import {
  AIDE_FICHIER,
  messageEnvoi,
  type ParentPieces,
  refusFichier,
  tailleLisible,
  urlEnvoi,
} from "./fichiers";
import { formatDate } from "./formats";
import styles from "./PiecesJointes.module.css";
import { soumettreRetraitPiece } from "./soumissionsPiece";

interface PropsPiecesJointes {
  parent: ParentPieces;
  pieces: readonly PieceVue[];
  peutJoindre: boolean;
  /** Page qui affiche la liste (avec `BandeauResultat`, pour le retrait). */
  retour: string;
}

/** Liste, téléchargement, retrait et ajout. Le titre de section est à la page. */
export function PiecesJointes({ parent, pieces, peutJoindre, retour }: PropsPiecesJointes) {
  return (
    <div className={styles.pieces}>
      {pieces.length === 0 ? (
        <p>Aucune pièce jointe.</p>
      ) : (
        <ul className={styles.liste}>
          {pieces.map((piece) => (
            <li key={piece.id}>
              <a href={`/api/projet/pieces-jointes/${piece.id}`} className={styles.nom}>
                {piece.nomOrigine}
              </a>
              <p>
                {libelleTypeFichier(piece.typeMime)}, {tailleLisible(piece.tailleOctets)}. Ajouté
                par {piece.auteur.nom} le {formatDate(new Date(piece.createdAt))}.
              </p>
              {piece.peutSupprimer ? (
                <div className={styles.commandes}>
                  <ConfirmationAction
                    ancre={`piece-${piece.id}`}
                    groupe="retrait-piece"
                    libelle="Retirer"
                    precision={`la pièce « ${piece.nomOrigine} »`}
                    couleurLibelle="lilas"
                    action={soumettreRetraitPiece}
                    retour={retour}
                    champs={{ pieceJointeId: piece.id }}
                    envoyer="Retirer la pièce jointe"
                    enCours="Retrait…"
                    couleur="corail"
                    icone="croix"
                  >
                    <p>
                      «&nbsp;{piece.nomOrigine}&nbsp;» ne sera plus affiché ni téléchargeable par le comité.
                    </p>
                  </ConfirmationAction>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {peutJoindre ? <Envoi parent={parent} nombre={pieces.length} /> : null}
    </div>
  );
}

const sansAbonnement = () => () => {};

function Envoi({ parent, nombre }: { parent: ParentPieces; nombre: number }) {
  // Pas de formulaire avant JavaScript : envoyé tel quel, il mettrait le nom dans l’adresse.
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<{ message: string; statut?: number }>();
  const [ajoute, setAjoute] = useState("");
  // Une pièce retirée : l’annonce d’un ajout antérieur n’a plus cours.
  const [connu, setConnu] = useState(nombre);
  if (nombre !== connu) {
    setConnu(nombre);
    if (nombre < connu) setAjoute("");
  }

  async function envoyer(evenement: FormEvent) {
    evenement.preventDefault();
    if (envoi) return;
    const fichier = champ.current?.files?.[0];
    const refus = refusFichier(fichier);
    setAjoute("");
    setErreur(refus ? { message: refus } : undefined);
    if (refus || !fichier) return;

    setEnvoi(true);
    try {
      const corps = new FormData();
      corps.set("fichier", fichier);
      const reponse = await fetch(urlEnvoi(parent), { method: "POST", body: corps });
      if (reponse.ok) {
        if (champ.current) champ.current.value = "";
        setAjoute(`«\u00A0${fichier.name}\u00A0» a été ajouté.`);
        router.refresh();
      } else {
        const lu: unknown = await reponse.json().catch(() => null);
        setErreur({ message: messageEnvoi(reponse.status, lu), statut: reponse.status });
      }
    } catch {
      setErreur({ message: "La connexion a été interrompue. Vérifiez le réseau, puis réessayez." });
    } finally {
      setEnvoi(false);
    }
  }

  if (!pret) {
    return (
      <noscript>
        <p>L’ajout d’un fichier demande JavaScript. Activez-le dans votre navigateur.</p>
      </noscript>
    );
  }
  return (
    <form onSubmit={envoyer} className={styles.envoi} aria-busy={envoi || undefined} noValidate>
      {erreur ? (
        <Bandeau type="erreur" titre="Le fichier n’a pas été ajouté">
          <p>{erreur.message}</p>
          {erreur.statut === 401 ? <a href={CONNEXION_EXPIREE}>Se reconnecter</a> : null}
        </Bandeau>
      ) : null}
      <Champ
        ref={champ}
        type="file"
        name="fichier"
        label="Ajouter une pièce jointe"
        aide={AIDE_FICHIER}
        accept={ACCEPT_FICHIER}
        onChange={() => {
          setErreur(undefined);
          setAjoute("");
        }}
      />
      <Capsule type="submit" couleur="terre" icone="coche" disabled={envoi}>
        {envoi ? "Envoi en cours…" : "Envoyer le fichier"}
      </Capsule>
      <p role="status">{envoi ? "Envoi en cours…" : ajoute}</p>
    </form>
  );
}
