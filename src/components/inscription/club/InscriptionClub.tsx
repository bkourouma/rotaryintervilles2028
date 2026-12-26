"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { AccordInformation } from "@/components/inscription/commun/AccordInformation";
import { BarreActions } from "@/components/inscription/commun/BarreActions";
import { focaliserPremiereErreur, messageErreur } from "@/components/inscription/commun/champs";
import { ErreurGenerale } from "@/components/inscription/commun/ErreurGenerale";
import { oublierCreation, type DossierMemorise } from "@/components/inscription/commun/memoire";
import { SansScript } from "@/components/inscription/commun/SansScript";
import { Tete } from "@/components/inscription/commun/Tete";
import { BlocPaiement } from "@/components/inscription/paiement/BlocPaiement";
import { Confirmation } from "@/components/inscription/paiement/Confirmation";
import { creerVerrou } from "@/components/inscription/paiement/logique";
import {
  modeSelonMontant,
  reglementPossible,
  resteApresEnregistrement,
  type ModePaiement,
} from "@/components/inscription/paiement/mode";
import { ReferenceAGarder } from "@/components/inscription/paiement/ReferenceAGarder";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { Texte } from "@/components/ui/Texte";
import { typographier } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { COTISATION_CLUB_FCFA } from "@/content/formules";
import { formatFCFA } from "@/lib/format";
import { creerInscriptionClub } from "@/server/actions/club";
import type { Erreurs } from "@/server/types";

import styles from "./Club.module.css";
import {
  clubMemorise,
  envoyerClub,
  restaurerSaisie,
  sauvegarderSaisie,
  type ChampTexte,
  type SaisieClub,
} from "./etat";

const sansAbonnement = () => () => {};

export function InscriptionClub({ mode }: { mode: ModePaiement }) {
  // La mémoire de session n’existe que dans le navigateur.
  const monte = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  if (monte) return <Parcours mode={mode} />;
  return (
    <div className={styles.ecran}>
      <Entete />
      <SansScript sujet="L’inscription d’un club" />
      <p role="status" data-avec-script>
        Chargement du formulaire…
      </p>
    </div>
  );
}

function Entete() {
  return (
    <>
      <Tete titre="Inscrire mon club" scene="cabosse">
        <p className={styles.cotisation}>
          Cotisation à taux unique
          <span className={styles.montant}>{typographier(formatFCFA(COTISATION_CLUB_FCFA))}</span>
        </p>
      </Tete>
      <Texte data-avec-script>Tout est à remplir, sauf ce qui est marqué « facultatif ».</Texte>
    </>
  );
}

function Parcours({ mode }: { mode: ModePaiement }) {
  const [dossier, setDossier] = useState<DossierMemorise | null>(clubMemorise);
  const racine = useRef<HTMLDivElement>(null);
  // Le titre ne prend le focus qu’après un changement d’écran, pas à l’arrivée.
  const changement = useRef(false);

  useEffect(() => {
    if (!changement.current) return;
    changement.current = false;
    // La confirmation place elle-même le focus sur son titre.
    racine.current?.querySelector<HTMLElement>("h1[data-titre]")?.focus();
  }, [dossier]);

  function cree(nouveau: DossierMemorise) {
    changement.current = true;
    setDossier(nouveau);
  }

  function recommencer() {
    // La saisie est déjà effacée à la création.
    oublierCreation("club");
    changement.current = true;
    setDossier(null);
  }

  const autre = (
    <div className={styles.autre}>
      <Capsule couleur="lilas" icone="point" onClick={recommencer}>
        Inscrire un autre club
      </Capsule>
    </div>
  );

  return (
    <div ref={racine} className={styles.ecran}>
      {dossier === null ? (
        <Formulaire onCree={cree} />
      ) : dossier.statut === "EN_ATTENTE_PAIEMENT" ? (
        <>
          <Tete titre="Votre club est enregistré" scene="antilope">
            <Texte serre>
              {resteApresEnregistrement(
                reglementPossible(modeSelonMontant(mode, dossier.virementRequis)),
                "club",
              )}
            </Texte>
          </Tete>
          <ReferenceAGarder reference={dossier.reference} email={dossier.email} />
          <BlocPaiement
            key={dossier.reference}
            mode={mode}
            genre="club"
            reference={dossier.reference}
            email={dossier.email}
            montantFcfa={dossier.montantFcfa}
            virementRequis={dossier.virementRequis}
            onStatut={(statut, montantFcfa) => setDossier({ ...dossier, statut, montantFcfa })}
          />
          {autre}
        </>
      ) : (
        <>
          <Confirmation
            genre="club"
            reference={dossier.reference}
            montantFcfa={dossier.montantFcfa}
            statut={dossier.statut}
          />
          {autre}
        </>
      )}
    </div>
  );
}

function Formulaire({ onCree }: { onCree: (dossier: DossierMemorise) => void }) {
  const [saisie, setSaisie] = useState<SaisieClub>(() => restaurerSaisie());
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [enCours, setEnCours] = useState(false);
  const [verrou] = useState(creerVerrou);
  const formulaire = useRef<HTMLFormElement>(null);

  useEffect(() => {
    focaliserPremiereErreur(formulaire.current);
  }, [erreurs]);

  function modifier(valeurs: Partial<SaisieClub>) {
    // Pendant l’envoi, la mémoire a pu être effacée : ne pas la réécrire.
    if (enCours) return;
    const suivante = { ...saisie, ...valeurs };
    setSaisie(suivante);
    sauvegarderSaisie(suivante);
  }

  function champ(nom: ChampTexte, cle: string = nom) {
    return {
      name: nom,
      value: saisie[nom],
      readOnly: enCours,
      erreur: messageErreur(erreurs, cle),
      onChange: (evenement: { target: { value: string } }) =>
        modifier({ [nom]: evenement.target.value }),
    };
  }

  async function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (!verrou.prendre()) return;
    setEnCours(true);
    setErreurs({});
    const envoi = await envoyerClub(saisie, creerInscriptionClub);
    if (envoi.type === "cree") {
      // Le verrou reste pris : ce formulaire ne crée qu’un dossier.
      onCree(envoi.dossier);
      return;
    }
    verrou.rendre();
    setEnCours(false);
    setErreurs(envoi.erreurs);
  }

  const aCorriger = Object.keys(erreurs).filter((cle) => cle !== "_global").length;

  return (
    <>
      <Entete />
      {/* `post` : en aucun cas les données ne partent dans l’adresse. */}
      <form
        ref={formulaire}
        className={styles.formulaire}
        method="post"
        onSubmit={envoyer}
        noValidate
        aria-busy={enCours}
      >
        <section className={styles.groupe}>
          <Titre niveau={2} taille="s">
            Le club
          </Titre>
          <div className={styles.champs}>
            <Champ
              label="Nom du club"
              {...champ("nomClub")}
              aria-required
              autoComplete="organization"
              autoCapitalize="words"
              maxLength={120}
              enterKeyHint="next"
            />
            <Champ
              label="Ville"
              {...champ("ville")}
              aria-required
              autoComplete="address-level2"
              autoCapitalize="words"
              maxLength={80}
              enterKeyHint="next"
            />
            <Champ
              label="Nombre de délégués estimé (facultatif)"
              {...champ("nombreDelegues")}
              inputMode="numeric"
              autoComplete="off"
              maxLength={3}
              enterKeyHint="next"
            />
          </div>
        </section>

        <section className={styles.groupe}>
          <Titre niveau={2} taille="s">
            La personne à contacter
          </Titre>
          <div className={`${styles.champs} ${styles.contact}`}>
            <Champ
              label="Nom"
              {...champ("nom", "contact.nom")}
              aria-required
              autoComplete="family-name"
              autoCapitalize="words"
              maxLength={80}
              enterKeyHint="next"
            />
            <Champ
              label="Prénoms"
              {...champ("prenoms", "contact.prenoms")}
              aria-required
              autoComplete="given-name"
              autoCapitalize="words"
              maxLength={120}
              enterKeyHint="next"
            />
            <Champ
              label="Fonction au club"
              {...champ("fonction", "contact.fonction")}
              aria-required
              autoComplete="organization-title"
              maxLength={80}
              enterKeyHint="next"
            />
            <Champ
              label="E-mail"
              {...champ("email", "contact.email")}
              type="email"
              inputMode="email"
              aria-required
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              enterKeyHint="next"
            />
            <Champ
              label="Téléphone"
              {...champ("telephone", "contact.telephone")}
              type="tel"
              inputMode="tel"
              aria-required
              autoComplete="tel"
              aide="Côte d’Ivoire (+225) : 10 chiffres. Autre pays : commencez par « + » et l’indicatif."
              enterKeyHint="done"
            />
          </div>
          <AccordInformation
            name="accordInformation"
            pour="club"
            coche={saisie.accordInformation}
            surChange={(accordInformation) => modifier({ accordInformation })}
          />
        </section>

        <ChoixCapsules
          legende="Usage de vos données"
          name="consentement"
          type="checkbox"
          empile
          defaultValue={saisie.consentement ? ["oui"] : []}
          onChange={(evenement) => {
            // L’événement remonte de la case jusqu’au groupe.
            const cible: EventTarget = evenement.target;
            if (cible instanceof HTMLInputElement) modifier({ consentement: cible.checked });
          }}
          erreur={messageErreur(erreurs, "consentement")}
          aide={
            <Link href="/confidentialite" className={styles.lien}>
              Lire la page sur la confidentialité
            </Link>
          }
          options={[
            {
              valeur: "oui",
              libelle: "J’accepte que ces données servent à l’inscription du club.",
              required: true,
            },
          ]}
        />

        <ErreurGenerale erreurs={erreurs} />
        <p role="status" className="lecteur-seul">
          {enCours
            ? "Envoi de l’inscription…"
            : aCorriger
              ? `Le formulaire contient ${aCorriger} ${aCorriger > 1 ? "erreurs" : "erreur"}.`
              : ""}
        </p>
        <BarreActions>
          <Capsule type="submit" couleur="corail" aria-disabled={enCours}>
            {enCours ? "Un instant…" : "Inscrire mon club"}
          </Capsule>
        </BarreActions>
      </form>
    </>
  );
}
