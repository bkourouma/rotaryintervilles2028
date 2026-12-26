"use client";

import { useEffect, useReducer, useRef, useState, type FormEvent } from "react";

import { appelerAction } from "@/components/inscription/commun/appel";
import { BarreActions } from "@/components/inscription/commun/BarreActions";
import { cleDEnvoi, oublierCle } from "@/components/inscription/commun/cle";
import { focaliserPremiereErreur } from "@/components/inscription/commun/champs";
import { ErreurGenerale } from "@/components/inscription/commun/ErreurGenerale";
import {
  lireDossierCree,
  memoriserCreation,
  oublierCreation,
  type DossierMemorise,
} from "@/components/inscription/commun/memoire";
import { Confirmation } from "@/components/inscription/paiement/Confirmation";
import { creerVerrou } from "@/components/inscription/paiement/logique";
import {
  modeSelonMontant,
  reglementPossible,
  resteApresEnregistrement,
  type ModePaiement,
  type Reglement,
} from "@/components/inscription/paiement/mode";
import { Capsule } from "@/components/ui/Capsule";
import { Etapes } from "@/components/ui/Etapes";
import { Texte } from "@/components/ui/Texte";
import { typographier } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { creerDossier } from "@/server/actions/inscription";
import type { Erreurs } from "@/server/types";

import type { PropsEtape } from "./champsEtape";
import { Decor } from "./Decor";
import { EtapeFormule } from "./EtapeFormule";
import { EtapeIdentite } from "./EtapeIdentite";
import { AutreInscription, EtapePaiement } from "./EtapePaiement";
import { EtapePourQui } from "./EtapePourQui";
import { EtapeRecapitulatif } from "./EtapeRecapitulatif";
import { EtapeSejour } from "./EtapeSejour";
import {
  effacerParcours,
  erreursAffichees,
  premiereEtapeEnErreur,
  reducteur,
  restaurerParcours,
  sauvegarderParcours,
  validerEtape,
  validerSaisie,
  versEntree,
  type Etape,
  type Saisie,
} from "./etat";
import { idFiche } from "./Fiche";
import {
  depart,
  etapeDemandee,
  etapeSuivante,
  lireEntree,
  nomsEtapes,
  peutRejoindreRecapitulatif,
  type Entree,
} from "./navigation";
import styles from "./Parcours.module.css";
import { ficheACompleter, ficheEnErreur, rangerErreurs } from "./presentation";
import { Resume, Total } from "./Resume";
import { useHistorique } from "./useHistorique";

/** Où porter le regard et le focus après le prochain rendu. */
type Cible = { vers: "titre" } | { vers: "erreur" } | { vers: "fiche"; cle: string };

const A_REMPLIR = "Tout est à remplir, sauf ce qui est marqué « facultatif ».";

function textes(
  etape: Etape,
  groupe: boolean,
  reglement: Reglement,
): { titre: string; chapo: string } {
  switch (etape) {
    case 1:
      return {
        titre: "Seul ou en groupe ?",
        chapo: "Six étapes courtes. Revenez en arrière quand vous voulez : rien ne se perd.",
      };
    case 2:
      return { titre: groupe ? "Votre groupe" : "Qui êtes-vous ?", chapo: A_REMPLIR };
    case 3:
      return groupe
        ? { titre: "Vos formules", chapo: "Une formule par personne, au choix de chacun." }
        : { titre: "Votre formule", chapo: "Touchez celle qui vous convient." };
    case 4:
      return { titre: "Votre séjour à Daloa", chapo: A_REMPLIR };
    case 5:
      return {
        titre: "Tout est juste ?",
        chapo: "Relisez, corrigez si besoin, puis enregistrez.",
      };
    case 6:
      return {
        titre: "C’est enregistré",
        chapo: resteApresEnregistrement(reglement, "dossier"),
      };
  }
}

export function ParcoursActif({ mode }: { mode: ModePaiement }) {
  const [initial] = useState(() =>
    depart(restaurerParcours(), lireDossierCree("dossier"), lireEntree(window.history.state)),
  );
  const [saisie, agir] = useReducer(reducteur, initial.saisie);
  const [dossier, setDossier] = useState(initial.dossier);
  const [etape, setEtape] = useState<Etape>(initial.etape);
  const [plusLoin, setPlusLoin] = useState<Etape>(initial.etape);
  const [ouverte, setOuverte] = useState(() => ficheACompleter(initial.saisie, initial.etape));
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [annonce, setAnnonce] = useState("");
  const [cible, setCible] = useState<Cible | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [verrou] = useState(creerVerrou);
  const racine = useRef<HTMLDivElement>(null);
  const historique = useHistorique(initial.dossier ? 6 : initial.etape, surRetour);

  useEffect(() => {
    // Une fois le dossier créé, plus rien de la saisie ne reste dans le navigateur.
    if (dossier) effacerParcours();
    else sauvegarderParcours(saisie, etape);
  }, [dossier, saisie, etape]);

  useEffect(() => {
    if (!cible) return;
    if (cible.vers === "titre") {
      window.scrollTo({ top: 0, behavior: "instant" });
      racine.current?.querySelector("h1")?.focus({ preventScroll: true });
    } else if (cible.vers === "erreur") {
      focaliserPremiereErreur(racine.current);
    } else {
      const fiche = document.getElementById(idFiche(cible.cle));
      fiche?.scrollIntoView({ block: "start" });
      fiche?.focus({ preventScroll: true });
    }
  }, [cible]);

  function montrer(suivante: Etape, lue: Saisie = saisie) {
    setEtape(suivante);
    setPlusLoin((vue) => Math.max(vue, suivante) as Etape);
    setOuverte(ficheACompleter(lue, suivante));
    setErreurs({});
    setAnnonce("");
    setCible({ vers: "titre" });
  }

  // Pendant l’enregistrement, rien ne bouge : ce qui part est ce qui a été relu.
  function modifierEtape(suivante: Etape) {
    if (!enCours) aller(suivante);
  }

  function aller(suivante: Etape) {
    historique.aller(suivante);
    montrer(suivante);
  }

  /** Boutons « retour » et « avance » du navigateur. */
  function surRetour(entree: Entree | null): Etape {
    // Dossier créé : aucune entrée ne ramène à une saisie qui le recréerait.
    if (dossier) return 6;
    const voulue = etapeDemandee(entree, etape, saisie);
    if (voulue !== etape) montrer(voulue);
    return voulue;
  }

  function signaler(trouvees: Erreurs, ou: Etape) {
    const nombre = Object.keys(trouvees).filter((cle) => cle !== "_global").length;
    const fiche = ficheEnErreur(saisie, trouvees, ou);
    setErreurs(trouvees);
    if (fiche) setOuverte(fiche);
    setAnnonce(
      nombre === 0 ? "" : nombre === 1 ? "Un point à corriger." : `${nombre} points à corriger.`,
    );
    setCible({ vers: "erreur" });
  }

  function precedent() {
    if (enCours) return;
    const cibleEtape = (etape - 1) as Etape;
    if (!historique.revenir(cibleEtape)) aller(cibleEtape);
  }

  function valider(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (etape === 5) {
      void enregistrer();
      return;
    }
    const trouvees = rangerErreurs(validerEtape(saisie, etape));
    if (Object.keys(trouvees).length) signaler(trouvees, etape);
    else aller(etapeSuivante(saisie, etape, plusLoin));
  }

  /** Amène à la première étape en erreur, champ en main. */
  function renvoyer(trouvees: Erreurs) {
    const rangees = rangerErreurs(trouvees);
    // Une erreur générale se lit ici : elle ne déplace personne, sauf champ à corriger.
    const { _global: generale, ...champs } = rangees;
    const ou = premiereEtapeEnErreur(champs) ?? 5;
    if (ou !== 5) aller(ou);
    signaler(generale ? { ...champs, _global: generale } : champs, ou);
  }

  async function enregistrer() {
    if (!verrou.prendre()) return;
    const locales = validerSaisie(saisie);
    if (Object.keys(locales).length) {
      verrou.rendre();
      renvoyer(locales);
      return;
    }
    setEnCours(true);
    setErreurs({});
    setAnnonce("Enregistrement de votre inscription…");
    const entree = versEntree(saisie);
    const cleIdempotence = cleDEnvoi("dossier", entree);
    const resultat = await appelerAction(() => creerDossier({ ...entree, cleIdempotence }));
    verrou.rendre();
    setEnCours(false);
    if (!resultat.ok) {
      renvoyer(erreursAffichees(saisie, resultat.erreurs));
      return;
    }
    const cree: DossierMemorise = {
      genre: "dossier",
      reference: resultat.reference,
      email: entree.payeur.email.trim().toLowerCase(),
      montantFcfa: resultat.montantTotalFcfa,
      statut: resultat.statut,
      virementRequis: resultat.virementRequis,
    };
    // Écrit tout de suite : la référence est gardée même si la page a été quittée.
    memoriserCreation(cree);
    effacerParcours();
    oublierCle("dossier");
    setDossier(cree);
    agir({ type: "reinitialiser" });
    setErreurs({});
    setAnnonce("");
    setCible({ vers: "titre" });
    historique.replier();
  }

  function recommencer() {
    oublierCreation("dossier");
    agir({ type: "reinitialiser" });
    setDossier(null);
    setEtape(1);
    setPlusLoin(1);
    setOuverte(null);
    setErreurs({});
    setAnnonce("");
    setCible({ vers: "titre" });
    historique.remplacer(1);
  }

  if (dossier && dossier.statut !== "EN_ATTENTE_PAIEMENT") {
    return (
      <div className={styles.fin}>
        <Confirmation
          genre="dossier"
          reference={dossier.reference}
          montantFcfa={dossier.montantFcfa}
          statut={dossier.statut}
        />
        <AutreInscription surClic={recommencer} />
      </div>
    );
  }

  const reglement = reglementPossible(modeSelonMontant(mode, dossier?.virementRequis));
  const groupe = saisie.type === "GROUPE";
  const affichee: Etape = dossier ? 6 : etape;
  const { titre, chapo } = textes(affichee, groupe, reglement);
  const props: PropsEtape = {
    saisie,
    erreurs,
    modifier(actions, clesTouchees = []) {
      if (enCours) return;
      for (const action of [actions].flat()) agir(action);
      if (clesTouchees.some((cle) => cle in erreurs)) {
        setErreurs(
          Object.fromEntries(
            Object.entries(erreurs).filter(([cle]) => !clesTouchees.includes(cle)),
          ),
        );
      }
    },
    reorganiser(actions, message) {
      for (const action of [actions].flat()) agir(action);
      setErreurs({});
      setAnnonce(message);
    },
    ouverte,
    ouvrir(cle) {
      setOuverte(cle);
      const visee = cle ?? ouverte;
      if (visee) setCible({ vers: "fiche", cle: visee });
    },
    deplier: setOuverte,
    annoncer: setAnnonce,
  };

  return (
    <div ref={racine} className={styles.parcours}>
      <Etapes etapes={nomsEtapes(reglement)} courante={affichee} className={styles.etapes} />
      <div className={styles.entete}>
        <Titre niveau={1} taille="m" tabIndex={-1}>
          <span className="lecteur-seul">{`Étape ${affichee} sur 6\u00A0: `}</span>
          {typographier(titre)}
        </Titre>
        <Texte serre>{chapo}</Texte>
      </div>

      <p role="status" className="lecteur-seul">
        {annonce}
      </p>

      {dossier ? (
        <div className={styles.corps}>
          <EtapePaiement
            mode={mode}
            dossier={dossier}
            surStatut={(statut, montantFcfa) => setDossier({ ...dossier, statut, montantFcfa })}
          />
          <AutreInscription surClic={recommencer} />
        </div>
      ) : (
        <form className={styles.corps} onSubmit={valider} noValidate aria-busy={enCours}>
          {etape === 1 ? <EtapePourQui {...props} /> : null}
          {etape === 2 ? <EtapeIdentite {...props} /> : null}
          {etape === 3 ? <EtapeFormule {...props} /> : null}
          {etape === 4 ? <EtapeSejour {...props} /> : null}
          {etape === 5 ? (
            <EtapeRecapitulatif {...props} reglement={reglement} surModifier={modifierEtape} />
          ) : null}
          <ErreurGenerale erreurs={erreurs} />
          <BarreActions statique={etape === 1}>
            {etape === 3 || etape === 5 ? (
              <Total saisie={saisie} className={styles.total} />
            ) : null}
            {etape > 1 ? (
              <Capsule couleur="lilas" taille="s" icone="retour" onClick={precedent}>
                Précédent
              </Capsule>
            ) : null}
            <Capsule
              type="submit"
              couleur={etape === 5 ? "corail" : "jaune"}
              className={styles.principale}
              aria-disabled={enCours}
            >
              {enCours
                ? "Un instant…"
                : etape === 5
                  ? "Enregistrer"
                  : peutRejoindreRecapitulatif(saisie, etape, plusLoin)
                    ? "Récapitulatif"
                    : "Continuer"}
            </Capsule>
          </BarreActions>
        </form>
      )}

      <div className={styles.cote}>
        <Decor key={affichee} etape={affichee} />
        {dossier ? null : <Resume saisie={saisie} />}
      </div>
    </div>
  );
}
