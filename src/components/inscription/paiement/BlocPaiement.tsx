"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { appelerAction } from "@/components/inscription/commun/appel";
import { BarreActions } from "@/components/inscription/commun/BarreActions";
import {
  focaliserPremiereErreur,
  messageChoix,
  messageErreur,
} from "@/components/inscription/commun/champs";
import { ErreurGenerale } from "@/components/inscription/commun/ErreurGenerale";
import { memoriserDossier } from "@/components/inscription/commun/memoire";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { Texte } from "@/components/ui/Texte";
import { typographier } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { formatFCFA } from "@/lib/format";
import { declarerPaiement, demarrerPaiement } from "@/server/actions/paiement";
import type { Erreurs } from "@/server/types";
import {
  LIBELLES_MOYEN_PAIEMENT,
  MOYENS_PAIEMENT,
  type StatutDossier,
} from "@/server/validation/constantes";

import { Coordonnees } from "./Coordonnees";
import {
  CHAMPS_DECLARATION,
  creerVerrou,
  erreursDeclaration,
  regrouperErreurs,
  suiteDemarrage,
  type Genre,
} from "./logique";
import { affichagePaiement, modeSelonMontant, MOTIF_VIREMENT, type ModePaiement } from "./mode";
import styles from "./Paiement.module.css";

export interface PropsBlocPaiement {
  mode: ModePaiement;
  genre: Genre;
  reference: string;
  email: string;
  montantFcfa: number;
  /** « Reprendre le paiement » après un refus ou un paiement resté ouvert. */
  libelleAction?: string;
  /** L’écran hôte est le suivi : ne pas y renvoyer. */
  auSuivi?: boolean;
  onStatut: (statut: StatutDossier, montantFcfa: number) => void;
  /** Le paiement en ligne refuse ce montant : seule la déclaration d’un virement est proposée. */
  virementRequis?: boolean;
}

type Vue =
  | { nom: "depart" }
  | { nom: "redirection"; url: string }
  | { nom: "declaration" }
  | { nom: "fini"; statut: "PAYE" | "PAIEMENT_A_VERIFIER" };

/** La carte se paie en ligne : on ne la propose pas pour un versement à déclarer. */
export const OPTIONS_MOYEN = MOYENS_PAIEMENT.filter((valeur) => valeur !== "CARTE").map((valeur) => ({
  valeur,
  libelle: LIBELLES_MOYEN_PAIEMENT[valeur],
}));

/**
 * Le moyen à déclarer. Quand le montant impose le virement, il n’y a rien à choisir : le serveur
 * refuse les autres moyens. Le champ est alors transmis caché.
 */
export function ChoixMoyen({
  virementRequis,
  erreur,
}: {
  virementRequis: boolean;
  erreur?: string;
}) {
  if (!virementRequis) {
    return (
      <ChoixCapsules legende="Moyen utilisé" name="moyen" options={OPTIONS_MOYEN} erreur={erreur} />
    );
  }
  return (
    <>
      <input type="hidden" name="moyen" value="VIREMENT" />
      <Texte>
        Moyen utilisé : virement bancaire. Aucun autre moyen n’est accepté pour ce montant.
      </Texte>
      {erreur ? <Bandeau type="erreur">{erreur}</Bandeau> : null}
    </>
  );
}

function titreVue(vue: Vue, libelleMontant: string): string {
  switch (vue.nom) {
    case "declaration":
      return "Déclarez votre paiement";
    case "fini":
      return vue.statut === "PAYE" ? "Paiement reçu" : "Paiement à vérifier";
    default:
      return libelleMontant;
  }
}

/**
 * Le montant d’abord, puis une seule action : payer en ligne, ou déclarer un versement. Seul ce
 * que le mode permet est montré. La référence est montrée par l’écran hôte, et rappelée ici
 * seulement à côté des coordonnées de règlement.
 */
export function BlocPaiement({
  mode,
  genre,
  reference,
  email,
  montantFcfa,
  libelleAction = "Continuer vers le paiement",
  auSuivi = false,
  onStatut,
  virementRequis = false,
}: PropsBlocPaiement) {
  const router = useRouter();
  const [vue, setVue] = useState<Vue>({ nom: "depart" });
  // Le paiement en ligne a été fermé depuis l’ouverture de la page.
  const [ferme, setFerme] = useState(false);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [enCours, setEnCours] = useState(false);
  // Total confirmé par le serveur, valable tant que la page ne transmet pas un nouveau montant.
  const [serveur, setServeur] = useState<{ base: number; montant: number } | null>(null);
  const [verrou] = useState(creerVerrou);
  const formulaire = useRef<HTMLFormElement>(null);
  const bloc = useRef<HTMLElement>(null);
  const focus = useRef(false);
  const montant = serveur?.base === montantFcfa ? serveur.montant : montantFcfa;
  const affichage = affichagePaiement(modeSelonMontant(mode, ferme || virementRequis), genre);

  // Le titre reçoit le focus quand l’écran change, pas à l’arrivée.
  useEffect(() => {
    if (!focus.current) return;
    focus.current = false;
    bloc.current?.querySelector("h2")?.focus();
  }, [vue.nom, ferme]);

  useEffect(() => {
    focaliserPremiereErreur(formulaire.current);
  }, [erreurs]);

  // Retour arrière depuis la page de paiement : le navigateur peut restaurer l’écran figé.
  useEffect(() => {
    const reprendre = (evenement: PageTransitionEvent) => {
      if (!evenement.persisted) return;
      verrou.rendre();
      setEnCours(false);
      setVue({ nom: "depart" });
    };
    window.addEventListener("pageshow", reprendre);
    return () => window.removeEventListener("pageshow", reprendre);
  }, [verrou]);

  function montrer(suivante: Vue) {
    focus.current = true;
    setVue(suivante);
  }

  function memoriser(statut: StatutDossier, total: number) {
    memoriserDossier({ genre, reference, email, montantFcfa: total, statut });
  }

  function terminer(statut: "PAYE" | "PAIEMENT_A_VERIFIER", total: number) {
    memoriser(statut, total);
    montrer({ nom: "fini", statut });
    onStatut(statut, total);
  }

  async function demarrer() {
    if (!verrou.prendre()) return;
    setEnCours(true);
    setErreurs({});
    const suite = suiteDemarrage(
      await appelerAction(() => demarrerPaiement({ reference, email })),
    );
    if (suite.type !== "erreur") setServeur({ base: montantFcfa, montant: suite.montantFcfa });

    if (suite.type === "redirection") {
      // Le verrou reste pris jusqu’au départ de la page.
      memoriser("EN_ATTENTE_PAIEMENT", suite.montantFcfa);
      setVue({ nom: "redirection", url: suite.url });
      window.location.assign(suite.url);
      return;
    }
    verrou.rendre();
    setEnCours(false);
    if (suite.type === "erreur") setErreurs(regrouperErreurs(suite.erreurs, []));
    else if (suite.type === "declaration") {
      focus.current = true;
      setFerme(true);
      // L’écran hôte relit le mode, pour que ses textes suivent.
      router.refresh();
    } else terminer(suite.statut, suite.montantFcfa);
  }

  async function declarer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const champs = new FormData(evenement.currentTarget);
    const saisie = {
      reference,
      email,
      moyen: champs.get("moyen"),
      referenceTransaction: champs.get("referenceTransaction"),
    };
    if (!verrou.prendre()) return;
    const locales = erreursDeclaration(saisie);
    if (locales) {
      verrou.rendre();
      setErreurs(locales);
      return;
    }
    setEnCours(true);
    setErreurs({});
    const resultat = await appelerAction(() => declarerPaiement(saisie));
    verrou.rendre();
    setEnCours(false);
    if (!resultat.ok) {
      setErreurs(regrouperErreurs(resultat.erreurs, CHAMPS_DECLARATION));
      return;
    }
    setServeur({ base: montantFcfa, montant: resultat.montantFcfa });
    terminer(resultat.statut, resultat.montantFcfa);
  }

  const annonce = !enCours
    ? ""
    : vue.nom === "redirection"
      ? "Ouverture de la page de paiement…"
      : vue.nom === "declaration"
        ? "Envoi de votre déclaration…"
        : "Préparation du paiement…";
  const suivi = erreurs._global && !auSuivi ? (
    <Texte taille="s">
      <Link href="/inscription/suivi" className={styles.lien}>
        Voir le suivi de mon inscription
      </Link>
    </Texte>
  ) : null;

  const depart = vue.nom === "depart" || vue.nom === "redirection";

  return (
    <section ref={bloc} className={styles.bloc} aria-busy={enCours}>
      <Titre niveau={2} taille="s" tabIndex={-1} className={depart ? styles.petit : undefined}>
        {titreVue(vue, affichage.montant)}
      </Titre>

      <p className={styles.montant}>
        {depart ? null : <span className={styles.terme}>{affichage.montant}</span>}
        <span className={styles.somme}>{typographier(formatFCFA(montant))}</span>
      </p>
      <p role="status" className="lecteur-seul">
        {annonce}
      </p>

      {depart ? (
        <>
          <ErreurGenerale erreurs={erreurs} />
          {suivi}
          {vue.nom === "redirection" ? (
            <Texte taille="s">
              {"Ouverture de la page de paiement… Rien ne se passe ? "}
              <a href={vue.url} className={styles.lien}>
                Ouvrir la page de paiement
              </a>
            </Texte>
          ) : null}
          {virementRequis ? <Texte>{MOTIF_VIREMENT}</Texte> : null}
          {affichage.consigne ? <Texte>{affichage.consigne}</Texte> : null}
          {affichage.coordonnees.length ? (
            <Coordonnees reference={reference} coordonnees={affichage.coordonnees} />
          ) : null}
          {affichage.moyensEnLigne ? (
            <>
              <BarreActions statique>
                <Capsule
                  couleur="corail"
                  className={styles.action}
                  onClick={demarrer}
                  aria-disabled={enCours}
                >
                  {enCours ? "Un instant…" : libelleAction}
                </Capsule>
              </BarreActions>
              <Texte taille="s">{affichage.moyensEnLigne}</Texte>
            </>
          ) : null}
          {affichage.declaration ? (
            <>
              <Texte taille="s">
                {virementRequis
                  ? "Virement envoyé ? Faites votre déclaration : le comité la vérifiera."
                  : affichage.declaration}
              </Texte>
              <BarreActions statique>
                <Capsule
                  couleur="lilas"
                  className={styles.action}
                  onClick={() => montrer({ nom: "declaration" })}
                >
                  J’ai déjà payé
                </Capsule>
              </BarreActions>
            </>
          ) : null}
        </>
      ) : null}

      {vue.nom === "declaration" ? (
        <form
          ref={formulaire}
          method="post"
          className={styles.formulaire}
          onSubmit={declarer}
          noValidate
        >
          <Texte>
            {virementRequis
              ? "Ne déclarez qu’un virement déjà envoyé : le comité le vérifiera. La référence de la transaction est nécessaire."
              : "Ne déclarez qu’un paiement déjà envoyé : le comité le vérifiera. Les deux réponses sont nécessaires."}
          </Texte>
          <ErreurGenerale erreurs={erreurs} />
          {suivi}
          <ChoixMoyen
            virementRequis={virementRequis}
            erreur={messageChoix(erreurs, "moyen", "moyen")}
          />
          <Champ
            label="Référence de la transaction"
            name="referenceTransaction"
            aria-required
            aide="Elle figure sur le reçu ou le message de confirmation."
            erreur={messageErreur(erreurs, "referenceTransaction")}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            enterKeyHint="send"
            maxLength={64}
          />
          <BarreActions statique>
            <Capsule
              couleur="lilas"
              taille="s"
              icone="retour"
              onClick={() => {
                if (enCours) return;
                setErreurs({});
                montrer({ nom: "depart" });
              }}
            >
              Retour
            </Capsule>
            <Capsule type="submit" className={styles.action} aria-disabled={enCours}>
              {enCours ? "Un instant…" : "Envoyer ma déclaration"}
            </Capsule>
          </BarreActions>
        </form>
      ) : null}

      {vue.nom === "fini" ? (
        <Bandeau type={vue.statut === "PAYE" ? "succes" : "information"}>
          {vue.statut === "PAYE"
            ? "Votre paiement est reçu."
            : "Votre paiement est à vérifier par le comité. Ne payez pas une seconde fois."}
        </Bandeau>
      ) : null}
    </section>
  );
}
