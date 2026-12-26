"use client";

import { useActionState, useEffect, useRef, useSyncExternalStore } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { espacer } from "@/components/ui/Texte.typo";

import { confirmerDesabonnement } from "./actions";
import styles from "./Desabonnement.module.css";
import { ETAT_INITIAL, type EtatDesabonnement } from "./etat";

const ECHEC_RESEAU = "L’envoi n’a pas abouti. Vérifiez votre connexion, puis réessayez.";

const sansAbonnement = () => () => {};

/** La réponse du serveur, avec les apostrophes et les espaces des textes de la page. */
const afficher = (message: string) => espacer(message.replaceAll("'", "’"));

/** Explication et bouton, puis réponse du serveur. */
export function Confirmation({ jeton }: { jeton: string }) {
  const hydrate = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

  // Coupure réseau : le bouton reste là. Posé après l’hydratation seulement, pour que le
  // rendu serveur garde l’action serveur, donc l’envoi sans JavaScript.
  const avecFilet = async (
    precedent: EtatDesabonnement,
    donnees: FormData,
  ): Promise<EtatDesabonnement> => {
    try {
      return await confirmerDesabonnement(precedent, donnees);
    } catch {
      return { statut: "erreur", message: ECHEC_RESEAU, essai: precedent.essai + 1 };
    }
  };

  const [etat, envoyer, enCours] = useActionState(
    hydrate ? avecFilet : confirmerDesabonnement,
    ETAT_INITIAL,
  );
  const reponse = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (etat.essai > 0) reponse.current?.focus();
  }, [etat]);

  // `autoFocus` : sans JavaScript, la page rechargée place aussi le lecteur sur la réponse.
  if (etat.statut === "confirme") {
    return (
      <Bandeau type="succes" titre="Demande prise en compte" ref={reponse} tabIndex={-1} autoFocus>
        {afficher(etat.message)}
      </Bandeau>
    );
  }

  return (
    <form action={envoyer} className={styles.formulaire}>
      {etat.statut === "erreur" ? (
        <Bandeau
          key={etat.essai}
          type="erreur"
          titre="Désabonnement non enregistré"
          ref={reponse}
          tabIndex={-1}
          autoFocus
        >
          {afficher(etat.message)}
        </Bandeau>
      ) : null}
      <Texte>
        En confirmant, vous ne recevrez plus nos messages d’information. Les messages pratiques
        liés à une inscription continueront de vous parvenir.
      </Texte>
      <input type="hidden" name="jeton" value={jeton} />
      <Capsule type="submit" taille="s" icone="point" className={styles.bouton} disabled={enCours}>
        {enCours ? "Envoi en cours…" : "Ne plus recevoir les messages d’information"}
      </Capsule>
      <p className="lecteur-seul" role="status">
        {enCours ? "Envoi en cours, veuillez patienter." : ""}
      </p>
    </form>
  );
}
