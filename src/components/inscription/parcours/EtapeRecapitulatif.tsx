import type { ReactNode } from "react";

import { messageErreur } from "@/components/inscription/commun/champs";
import { insecable } from "@/components/inscription/commun/insecable";
import { annonceEnregistrement, type Reglement } from "@/components/inscription/paiement/mode";
import { Capsule } from "@/components/ui/Capsule";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { Texte } from "@/components/ui/Texte";
import { typographier } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { formules } from "@/content/formules";
import { formatFCFA } from "@/lib/format";
import { LIBELLES_TAILLE_TSHIRT } from "@/server/validation/constantes";

import type { PropsEtape } from "./champsEtape";
import {
  participantEstPayeur,
  participantsInscrits,
  type Etape,
  type Identite,
} from "./etat";
import { activites, nomPersonne, resumeQualite, resumeSejour, telephoneLisible } from "./presentation";
import styles from "./Recapitulatif.module.css";

/** Au-delà, les listes se replient : le bouton d’enregistrement reste proche. */
const PERSONNES_DEPLIEES = 6;

export function EtapeRecapitulatif({
  saisie,
  erreurs,
  modifier,
  reglement,
  surModifier,
}: PropsEtape & { reglement: Reglement; surModifier: (etape: Etape) => void }) {
  const inscrits = participantsInscrits(saisie);
  const groupe = saisie.type === "GROUPE";
  const nom = (rang: number) => nomPersonne(inscrits[rang], `Participant ${rang + 1}`);

  return (
    <>
      <Partie titre="Pour qui" etape={1} surModifier={surModifier}>
        <Texte>{groupe ? `Un groupe de ${inscrits.length} personnes` : "Une personne"}</Texte>
      </Partie>

      <Partie titre="Identité" etape={2} surModifier={surModifier}>
        {groupe && !saisie.payeurParticipe ? (
          <div className={styles.personne}>
            <p className={styles.nom}>{nomPersonne(saisie.payeur, "Payeur")}</p>
            <p className={styles.detail}>Paie pour le groupe</p>
            <Contact identite={saisie.payeur} />
          </div>
        ) : null}
        <Personnes nombre={inscrits.length}>
          {inscrits.map((p, rang) => (
            <li key={p.cle} className={styles.personne}>
              <p className={styles.nom}>{nom(rang)}</p>
              <Contact identite={p} />
              <p className={styles.detail}>{resumeQualite(p)}</p>
              {participantEstPayeur(saisie, p.cle) ? (
                <p className={styles.detail}>Paie pour le groupe</p>
              ) : null}
            </li>
          ))}
        </Personnes>
      </Partie>

      <Partie titre={groupe ? "Formules" : "Formule"} etape={3} surModifier={surModifier}>
        <Personnes nombre={inscrits.length}>
          {inscrits.map((p, rang) => {
            const formule = formules.find(({ code }) => code === p.formule);
            return formule ? (
              <li key={p.cle} className={styles.personne}>
                {groupe ? <p className={styles.detail}>{nom(rang)}</p> : null}
                <p className={styles.tarif}>
                  <span>{formule.libelle}</span>
                  <span>{typographier(formatFCFA(formule.tarifFcfa))}</span>
                </p>
              </li>
            ) : null;
          })}
        </Personnes>
      </Partie>

      <Partie titre="Séjour" etape={4} surModifier={surModifier}>
        <Personnes nombre={inscrits.length}>
          {inscrits.map((p, rang) => (
            <li key={p.cle} className={styles.personne}>
              {groupe ? <p className={styles.nom}>{nom(rang)}</p> : null}
              <p className={styles.detail}>{resumeSejour(p)}</p>
              {activites(p) ? <p className={styles.detail}>{activites(p)}</p> : null}
              {p.tailleTshirt ? (
                <p className={styles.detail}>
                  {insecable(`T-shirt ${LIBELLES_TAILLE_TSHIRT[p.tailleTshirt]}`)}
                </p>
              ) : null}
              {p.restrictionsAlimentaires.trim() ? (
                <p className={styles.detail}>
                  Restrictions&nbsp;: {p.restrictionsAlimentaires.trim()}
                </p>
              ) : null}
            </li>
          ))}
        </Personnes>
      </Partie>

      <div className={styles.accord}>
        <ChoixCapsules
          type="checkbox"
          legende="Vos données"
          name="consentement"
          options={[
            {
              valeur: "oui",
              libelle:
                "J’accepte que le comité d’organisation utilise ces informations pour gérer l’inscription.",
              required: true,
            },
          ]}
          defaultValue={saisie.consentement ? ["oui"] : []}
          erreur={messageErreur(erreurs, "consentement")}
          onChange={(evenement) =>
            modifier(
              {
                type: "definirConsentement",
                valeur: (evenement.target as unknown as HTMLInputElement).checked,
              },
              ["consentement"],
            )
          }
        />
        {/* Nouvel onglet : la saisie en cours reste à l’écran. */}
        <a
          href="/confidentialite"
          target="_blank"
          rel="noopener"
          className={styles.lien}
        >
          Lire la page Confidentialité (nouvel onglet)
        </a>
      </div>
      <Texte>{annonceEnregistrement(reglement)}</Texte>
    </>
  );
}

function Partie({
  titre,
  etape,
  surModifier,
  children,
}: {
  titre: string;
  etape: Etape;
  surModifier: (etape: Etape) => void;
  children: ReactNode;
}) {
  const id = `recapitulatif-${etape}`;
  return (
    <section className={styles.partie} aria-labelledby={id}>
      <div className={styles.tete}>
        <Titre niveau={2} taille="s" id={id}>
          {titre}
        </Titre>
        <Capsule
          couleur="lilas"
          taille="s"
          aria-describedby={id}
          onClick={() => surModifier(etape)}
        >
          Modifier
        </Capsule>
      </div>
      {children}
    </section>
  );
}

function Personnes({ nombre, children }: { nombre: number; children: ReactNode }) {
  const liste = (
    <ul role="list" className={styles.personnes}>
      {children}
    </ul>
  );
  if (nombre <= PERSONNES_DEPLIEES) return liste;
  return (
    <details className={styles.pli}>
      <summary>{`Voir les ${nombre} personnes`}</summary>
      {liste}
    </details>
  );
}

function Contact({ identite }: { identite: Identite }) {
  return (
    <>
      <p className={styles.detail}>{identite.email.trim()}</p>
      <p className={styles.detail}>{telephoneLisible(identite.telephone)}</p>
      <p className={styles.detail}>
        {`Actualités par e-mail ou WhatsApp\u00A0: ${identite.accordInformation ? "oui" : "non"}`}
      </p>
    </>
  );
}
