// Passage d’une étape à l’autre, côté serveur : lit le formulaire, interroge le moteur, rend
// l’état suivant. Appelé par `actions.ts` ; n’est pas lui-même un point d’entrée public.
import { createHash } from "node:crypto";

import { redirect } from "next/navigation";

import { apercuAudience, apercuMessage } from "@/server/communication/actions/audiences";
import {
  creerCampagne,
  lireCampagne,
  listerCampagnes,
  modifierCampagne,
} from "@/server/communication/actions/campagnes";
import { lireModele, listerModeles } from "@/server/communication/actions/modeles";
import type { ApercuAudience } from "@/server/communication/audiences/apercus";
import { CANAUX_MESSAGE, CATEGORIES_MESSAGE } from "@/server/communication/constantes";
import {
  VARIABLES_MESSAGE,
  type VariableMessage,
} from "@/server/communication/modeles/variables";
import { profilConnecte } from "@/server/projet/profil";
import type { Erreurs, Resultat } from "@/server/types";

import { annoncer } from "../../conclure";
import { sessionRefusee } from "../../garde";
import { CONNEXION_EXPIREE } from "../../url";
import { CHEMINS } from "../commun/chemins";
import { INFORMATION_ENREGISTREE } from "./affichage";
import type { Etape, EtatParcours } from "./etat";
import { FAITS_NOUVEAU } from "./faits";
import {
  appliquerModele,
  brouillonDeSaisie,
  cibleDeSaisie,
  contenuDeSaisie,
  type EffetCategorie,
  erreursDeSaisie,
  lireSaisie,
  premier,
  type Saisie,
  saisieDeCampagne,
  typeDeSaisie,
} from "./saisie";

type Suite = Omit<EtatParcours, "tour" | "campagneId">;

export const PASSE_EN_INFORMATION =
  "Ce modèle est un message d’information : l’envoi passe en « information ». Seules les personnes qui acceptent les informations le recevront, et les destinataires sont recalculés.";
export const RESTE_EN_INFORMATION =
  "Ce modèle est un message pratique, mais l’envoi reste en « information » : il ne part qu’aux personnes qui acceptent les informations. Pour écrire aussi aux autres, changez la catégorie à l’étape « Canal ».";
export const TEXTE_D_INFORMATION =
  "Le texte vient d’un modèle d’information : l’envoi reste en « information », et les destinataires sont recalculés. Pour un message pratique, écrivez un nouveau message.";
export const MODELE_ILLISIBLE =
  "Le modèle dont vient le texte n’est plus lisible : par prudence, l’envoi reste en « information ». Pour un message pratique, écrivez un nouveau message.";
export const TEXTE_DEJA_EN_INFORMATION =
  "Ce texte est celui d’un message d’information déjà enregistré : il reste en « information ». Pour un message pratique, écrivez un nouveau message.";
const RESTE_APRES_ENREGISTREMENT = `Ce modèle est un message pratique, mais l’envoi reste en « information ». ${INFORMATION_ENREGISTREE}`;

const NOTES_CATEGORIE: Record<EffetCategorie, string> = {
  "devient-information": PASSE_EN_INFORMATION,
  "reste-information": RESTE_EN_INFORMATION,
};

const reunir = (...notes: (string | undefined | false)[]) =>
  notes.filter(Boolean).join(" ") || undefined;

export const LIMITE_MONTANT_DU =
  "Ce modèle réclame le montant dû : les destinataires sont limités aux inscriptions en attente de paiement. Ce filtre se change à l’étape « Destinataires ».";

export const texteDe = (formulaire: FormData, champ: string): string => {
  const valeur = formulaire.get(champ);
  return typeof valeur === "string" ? valeur : "";
};

/** Le brouillon a été lancé, planifié ou annulé entre-temps : sa fiche le montre. */
export const versLaFiche = (campagneId: string): Promise<never> =>
  annoncer(CHEMINS.campagne(campagneId), FAITS_NOUVEAU.dejaLance);

export async function plusUnBrouillon(campagneId: string): Promise<boolean> {
  const lue = await lireCampagne(campagneId);
  return lue.ok && lue.campagne.statut !== "BROUILLON";
}

/** Canal, catégorie et cible d’un aperçu : le moindre changement le périme. */
const signer = (saisie: Saisie): string =>
  createHash("sha256")
    .update(
      JSON.stringify([
        premier(saisie, "canal"),
        premier(saisie, "categorie"),
        cibleDeSaisie(saisie),
      ]),
    )
    .digest("base64url");

const refuser = (etape: Etape, saisie: Saisie, erreurs: Erreurs): Suite => ({
  etape,
  saisie,
  erreurs: erreursDeSaisie(erreurs, saisie),
  focus: "erreur",
});

function exigerSession(resultat: Resultat): void {
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
}

/** Destinataires de la saisie. `avecTexte` : écarte aussi à qui une donnée du message manque. */
async function calculerAudience(saisie: Saisie, avecTexte: boolean): Promise<Resultat<ApercuAudience>> {
  const manques = avecTexte ? controlerTexte(saisie) : null;
  if (manques) return { ok: false, erreurs: manques };
  const { canal, categorie, objet, corps } = contenuDeSaisie(saisie);
  const resultat = await apercuAudience({
    cible: cibleDeSaisie(saisie),
    canal,
    categorie,
    ...(avecTexte && { objet, corps }),
  });
  exigerSession(resultat);
  return resultat;
}

function controlerCanal(saisie: Saisie): Erreurs | null {
  const erreurs: Erreurs = {};
  const { canal, categorie } = contenuDeSaisie(saisie);
  if (!CANAUX_MESSAGE.some((valeur) => valeur === canal)) {
    erreurs.canal = ["Choisissez comment envoyer le message."];
  }
  if (!CATEGORIES_MESSAGE.some((valeur) => valeur === categorie)) {
    erreurs.categorie = ["Choisissez la catégorie : elle décide de qui peut recevoir le message."];
  }
  return Object.keys(erreurs).length > 0 ? erreurs : null;
}

/** Sans texte, l’aperçu de l’audience ne contrôle rien : les deux manques se disent ici. */
function controlerTexte(saisie: Saisie): Erreurs | null {
  const erreurs: Erreurs = {};
  const { canal, objet, corps } = contenuDeSaisie(saisie);
  if (canal === "EMAIL" && !objet) erreurs.objet = ["Un e-mail a besoin d’un objet."];
  if (!corps) erreurs.corps = ["Écrivez le message."];
  return Object.keys(erreurs).length > 0 ? erreurs : null;
}

/** Étape 2, avec son aperçu dès qu’une cible est choisie. */
async function montrerDestinataires(saisie: Saisie, focus?: "apercu"): Promise<Suite> {
  if (!premier(saisie, "type")) {
    return focus
      ? refuser(2, saisie, { type: ["Choisissez à qui écrire."] })
      : { etape: 2, saisie };
  }
  const audience = await calculerAudience(saisie, false);
  if (!audience.ok) {
    // Arrivée sur l’étape avec une cible incomplète : rien n’est encore demandé.
    return focus ? refuser(2, saisie, audience.erreurs) : { etape: 2, saisie };
  }
  return { etape: 2, saisie, audience, apercuDe: signer(saisie), focus };
}

/** Étape 3 : l’échantillon sert à choisir la personne de l’aperçu. */
async function montrerMessage(saisie: Saisie): Promise<Suite> {
  const audience = await calculerAudience(saisie, false);
  if (!audience.ok) return refuser(2, saisie, audience.erreurs);
  return { etape: 3, saisie, audience };
}

async function versDestinataires(saisie: Saisie): Promise<Suite> {
  const erreurs = controlerCanal(saisie);
  return erreurs ? refuser(1, saisie, erreurs) : montrerDestinataires(saisie);
}

async function validerDestinataires(saisie: Saisie, vu: string): Promise<Suite> {
  const suite = await montrerDestinataires(saisie, "apercu");
  if (suite.erreurs) return suite;
  // On n’avance que sur les destinataires affichés.
  if (vu !== suite.apercuDe) {
    return {
      ...suite,
      note: "Vos choix ne correspondaient plus aux destinataires affichés. Voici les destinataires à jour : vérifiez-les, puis continuez.",
    };
  }
  return { etape: 3, saisie, audience: suite.audience };
}

async function reprendreModele(saisie: Saisie, modeleId: string): Promise<Suite> {
  const suite = await montrerMessage(saisie);
  if (suite.erreurs) return suite;
  if (!modeleId) return { ...suite, erreurs: { modele: ["Choisissez un modèle."] }, focus: "erreur" };
  const lu = await lireModele(modeleId);
  if (!lu.ok) {
    exigerSession(lu);
    return { ...suite, erreurs: { modele: Object.values(lu.erreurs).flat() }, focus: "erreur" };
  }
  if (lu.modele.canal !== premier(saisie, "canal")) {
    return {
      ...suite,
      erreurs: { modele: ["Ce modèle est prévu pour un autre canal."] },
      focus: "erreur",
    };
  }
  const { saisie: remplie, limite, effet } = appliquerModele(saisie, lu.modele);
  // Le filtre a pu changer : l’échantillon est relu avec lui.
  const suivante = await montrerMessage(remplie);
  return {
    ...suivante,
    note: reunir(
      effet && NOTES_CATEGORIE[effet],
      limite && typeDeSaisie(saisie) !== "COMITE" && LIMITE_MONTANT_DU,
    ),
    focus: suivante.focus ?? "corps",
  };
}

/** Sans JavaScript, le bouton d’une variable l’ajoute à la fin du texte. */
async function insererVariable(saisie: Saisie, nom: string): Promise<Suite> {
  const variable = VARIABLES_MESSAGE.find((connue): connue is VariableMessage => connue === nom);
  const corps = premier(saisie, "corps") ?? "";
  const suivante: Saisie = variable
    ? { ...saisie, corps: [`${corps}${corps && !/\s$/.test(corps) ? " " : ""}{{${variable}}}`] }
    : saisie;
  return { ...(await montrerMessage(suivante)), focus: "corps" };
}

async function montrerApercu(saisie: Saisie, destinataire: string): Promise<Suite> {
  const audience = await calculerAudience(saisie, true);
  if (!audience.ok) return refuser(3, saisie, audience.erreurs);
  const suite: Suite = { etape: 3, saisie, audience, focus: "apercu" };
  const { canal, categorie, objet, corps } = contenuDeSaisie(saisie);
  const apercu = await apercuMessage({
    cible: cibleDeSaisie(saisie),
    canal,
    categorie,
    objet,
    corps,
    // Une personne écartée depuis laisse la place à la première de la liste.
    destinataire: audience.echantillon.some(({ cle }) => cle === destinataire)
      ? destinataire
      : undefined,
  });
  if (!apercu.ok) return { ...refuser(3, saisie, apercu.erreurs), audience };
  return { ...suite, apercu: { destinataire: apercu.destinataire, rendu: apercu.rendu } };
}

/** Enregistre le brouillon, puis montre la vérification, toujours relue en base. */
async function enregistrer(saisie: Saisie, campagneId: string | undefined): Promise<Suite> {
  // Le moteur n’a pas ce contrôle à l’enregistrement : accolades, variables, lien réservé.
  const audience = await calculerAudience(saisie, true);
  if (!audience.ok) return refuser(3, saisie, audience.erreurs);

  const brouillon = brouillonDeSaisie(saisie);
  const resultat = campagneId
    ? await modifierCampagne({ campagneId, ...brouillon })
    : await creerCampagne(brouillon);
  if (!resultat.ok) {
    exigerSession(resultat);
    if (campagneId && (await plusUnBrouillon(campagneId))) return versLaFiche(campagneId);
    // Passé en information ailleurs, à l’instant : même écran que la règle ci-dessus.
    if (campagneId && resultat.erreurs.categorie) {
      const enInformation: Saisie = { ...saisie, categorie: ["INFORMATION"] };
      return { ...refuser(1, enInformation, resultat.erreurs), informationSeule: true };
    }
    return { ...refuser(3, saisie, resultat.erreurs), audience };
  }
  // Le brouillon entre dans l’adresse : la page se recharge et se retrouve sans rien perdre.
  if (!campagneId) return annoncer(CHEMINS.reprendre(resultat.id), FAITS_NOUVEAU.enregistre);
  return { etape: 4, saisie: {} };
}

async function ouvrir(etape: string, saisie: Saisie): Promise<Suite> {
  if (etape === "2") return versDestinataires(saisie);
  if (etape === "3") return montrerMessage(saisie);
  return { etape: 1, saisie };
}

const normaliser = (texte: string) => texte.replace(/\s+/g, " ").trim();

/**
 * Pourquoi un texte pas encore enregistré est tenu pour une information, ou `null`. Le champ
 * caché `modeleRepris` n’est qu’un indice : le texte est aussi comparé aux modèles et aux envois
 * d’information, pour un formulaire ancien (retour arrière) ou privé de ce champ.
 */
async function raisonInformation(saisie: Saisie): Promise<string | null> {
  const modeleId = premier(saisie, "modeleRepris");
  if (modeleId) {
    const lu = await lireModele(modeleId);
    if (!lu.ok) {
      exigerSession(lu);
      return MODELE_ILLISIBLE;
    }
    if (lu.modele.categorie === "INFORMATION") return TEXTE_D_INFORMATION;
  }

  const corps = normaliser(premier(saisie, "corps") ?? "");
  if (!corps) return null;
  const liste = await listerModeles();
  if (!liste.ok) {
    exigerSession(liste);
    return MODELE_ILLISIBLE;
  }
  const memes = liste.modeles.filter((modele) => normaliser(modele.corps) === corps);
  if (memes.some(({ categorie }) => categorie === "INFORMATION")) return TEXTE_D_INFORMATION;
  // Le texte d’un modèle pratique reste pratique, même s’il est déjà parti en information.
  if (memes.length > 0) return null;

  const recentes = await listerCampagnes({ parPage: 100 });
  if (!recentes.ok) {
    exigerSession(recentes);
    return MODELE_ILLISIBLE;
  }
  for (const { id, categorie, statut } of recentes.elements) {
    if (categorie !== "INFORMATION" || statut === "ANNULEE") continue;
    const lue = await lireCampagne(id);
    if (lue.ok && normaliser(lue.campagne.corps) === corps) return TEXTE_DEJA_EN_INFORMATION;
  }
  return null;
}

/** Avant le premier enregistrement (ou sur un brouillon pratique) : jamais d’élargissement. */
async function garderInformation(saisie: Saisie): Promise<{ saisie: Saisie; note?: string }> {
  if (premier(saisie, "categorie") !== "PRATIQUE") return { saisie };
  const note = await raisonInformation(saisie);
  return note ? { saisie: { ...saisie, categorie: ["INFORMATION"] }, note } : { saisie };
}

export async function traiterEtape(
  tour: number,
  formulaire: FormData,
): Promise<EtatParcours> {
  if (!(await profilConnecte())) redirect(CONNEXION_EXPIREE);
  const campagneId = texteDe(formulaire, "campagneId") || undefined;
  const [intention, precision = ""] = texteDe(formulaire, "intention").split(":");
  const etape = texteDe(formulaire, "etape");
  const suivre = (suite: Suite): EtatParcours => ({ ...suite, campagneId, tour: tour + 1 });

  if (etape === "4") {
    // La vérification n’envoie que l’identifiant : le brouillon fait foi.
    const lue = await lireCampagne(campagneId);
    if (!lue.ok) {
      exigerSession(lue);
      return suivre({ etape: 4, saisie: {}, erreurs: lue.erreurs, focus: "erreur" });
    }
    if (lue.campagne.statut !== "BROUILLON") return versLaFiche(lue.campagne.id);
    const suite = await ouvrir(precision, saisieDeCampagne(lue.campagne));
    return suivre({ ...suite, informationSeule: lue.campagne.categorie === "INFORMATION" });
  }

  const recue = lireSaisie(formulaire);
  let informationSeule = false;
  if (campagneId) {
    // La catégorie enregistrée fait foi, quoi que renvoie le formulaire (ancien ou modifié).
    const enInformation: Saisie = { ...recue, categorie: ["INFORMATION"] };
    const lue = await lireCampagne(campagneId);
    if (!lue.ok) {
      exigerSession(lue);
      return suivre(refuser(1, enInformation, lue.erreurs));
    }
    if (lue.campagne.statut !== "BROUILLON") return versLaFiche(lue.campagne.id);
    informationSeule = lue.campagne.categorie === "INFORMATION";
    if (informationSeule && premier(recue, "categorie") === "PRATIQUE") {
      const refus = refuser(1, enInformation, {
        categorie: ["La catégorie n’a pas été changée."],
      });
      return suivre({ ...refus, informationSeule });
    }
  }

  const { saisie, note } = await garderInformation(recue);
  const suite = await traiterSaisie(etape, intention, precision, saisie, formulaire, campagneId);
  const dite = informationSeule
    ? suite.note?.replace(RESTE_EN_INFORMATION, RESTE_APRES_ENREGISTREMENT)
    : suite.note;
  return suivre({
    ...suite,
    informationSeule: informationSeule || suite.informationSeule,
    note: reunir(note, dite),
  });
}

async function traiterSaisie(
  etape: string,
  intention: string,
  precision: string,
  saisie: Saisie,
  formulaire: FormData,
  campagneId: string | undefined,
): Promise<Suite> {
  if (intention === "aller") return ouvrir(precision, saisie);
  if (etape === "1") return versDestinataires(saisie);

  const refusCanal = controlerCanal(saisie);
  if (refusCanal) return refuser(1, saisie, refusCanal);
  if (etape === "2") {
    return intention === "continuer"
      ? validerDestinataires(saisie, texteDe(formulaire, "apercuDe"))
      : montrerDestinataires(saisie, "apercu");
  }
  switch (intention) {
    case "modele":
      return reprendreModele(saisie, texteDe(formulaire, "modele"));
    case "inserer":
      return insererVariable(saisie, precision);
    case "continuer":
      return enregistrer(saisie, campagneId);
    default:
      return montrerApercu(saisie, texteDe(formulaire, "destinataire"));
  }
}
