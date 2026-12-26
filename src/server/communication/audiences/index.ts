// Audiences : qui reçoit un message, et qui en est écarté.
//
// Chaque source (participant, payeur, club, compte) donne une « fiche ». Les fiches sont
// classées par préférence puis groupées par clé du canal (adresse ou numéro normalisé) :
// la première ADMISSIBLE d'un groupe est le destinataire, les suivantes sont des doublons.
// Toute fiche est retenue ou écartée avec son motif. L'accord est personnel (par fiche) ; le
// désabonnement suit l'adresse et le numéro, quelle que soit la fiche qui les porte.
import type { Prisma } from "@/generated/prisma/client";
import { formatFCFA } from "@/lib/format";
import { contient, normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { emailSchema } from "@/server/validation/commun";
import {
  LIBELLES_CODE_FORMULE,
  LIBELLES_STATUT_DOSSIER,
  type CodeFormule,
  type StatutDossier,
} from "@/server/validation/constantes";

import type { CanalMessage, MotifEcart } from "../constantes";
import {
  contactsDesabonnes,
  normaliserContact,
  normaliserEmail,
  normaliserTelephone,
} from "../desabonnement/contacts";
import type {
  CibleAudience,
  CibleClubs,
  CibleComite,
  CibleInscrits,
  OptionsAudience,
  ResultatAudience,
  VariablesDestinataire,
} from "../types";

interface Fiche {
  /** « participant:<id> », « payeur:<dossier> », « club:<id> » ou « compte:<id> ». */
  source: string;
  nomAffiche: string;
  /** Tels qu'enregistrés. */
  email: string | null;
  telephone: string | null;
  /** Accord aux messages d'information ; sans objet (vrai) pour le comité. */
  accord: boolean;
  /** Toutes les adresses et tous les numéros de la fiche, pour le désabonnement. */
  contacts: (string | null)[];
  /** La personne a coupé les envois par sa préférence de compte. */
  refus: boolean;
  variables: VariablesDestinataire;
}

/** Ordre de préférence entre fiches de même clé : le plus petit d'abord. */
interface Rang {
  priorite: number;
  date: number;
  ordre: string;
}
type FicheRangee = Fiche & Rang;

const emailValide = (valeur: string | null): string | null => {
  const lu = emailSchema.safeParse(valeur ?? "");
  return lu.success ? lu.data : null;
};

const renseigne = (valeur: string | null | undefined): string | null =>
  valeur?.trim() ? valeur : null;

const afficher = (prenoms: string, nom: string | null) =>
  [prenoms, nom].filter(Boolean).join(" ");

function lienSuivi(): string | null {
  const site = process.env.APP_URL?.trim().replace(/\/+$/, "") ?? "";
  return /^https?:\/\//.test(site) ? `${site}/inscription/suivi` : null;
}

const impaye = (statut: StatutDossier) =>
  statut === "EN_ATTENTE_PAIEMENT" || statut === "PAIEMENT_A_VERIFIER";

/**
 * Montant à réclamer, ou `null`. Une valeur UNIQUEMENT en attente de paiement : un message
 * qui l'utilise (rappel) ne part ainsi ni à qui a payé, ni à qui a déclaré un paiement.
 */
function montantDu(statut: StatutDossier, totalFcfa: number): string | null {
  return statut === "EN_ATTENTE_PAIEMENT" ? formatFCFA(totalFcfa) : null;
}

/** Non payé avec un montant à réclamer, non payé, payé, annulé. */
function priorite(statut: StatutDossier, du: string | null): number {
  if (impaye(statut)) return du === null ? 1 : 0;
  return statut === "PAYE" ? 2 : 3;
}

const filtreStatuts = (statuts: StatutDossier[]) =>
  statuts.length ? { in: statuts } : { not: "ANNULE" as const };

// --- Inscrits ---

type Dossier = Prisma.DossierInscriptionGetPayload<{ include: { participants: true } }>;
type Participant = Dossier["participants"][number];

/**
 * Mêmes nom, prénoms, adresse ET numéro, champ par champ. Au moindre écart, ce sont deux
 * fiches : des proches partagent souvent un nom ou un contact, et l'accord de l'un ne vaut
 * jamais pour le contact de l'autre.
 */
function estLePayeur(p: Participant, d: Dossier): boolean {
  const numero = (saisie: string) => normaliserTelephone(saisie) ?? saisie.trim();
  return (
    normaliser(p.nom) === normaliser(d.payeurNom) &&
    normaliser(p.prenoms) === normaliser(d.payeurPrenoms) &&
    normaliserEmail(p.email) === normaliserEmail(d.payeurEmail) &&
    numero(p.telephone) === numero(d.payeurTelephone)
  );
}

function filtreDePersonne(cible: CibleInscrits): ((p: Participant) => boolean) | null {
  const dans = <T>(liste: T[], valeur: T) => !liste.length || liste.includes(valeur);
  const oui = (attendu: boolean | undefined, valeur: boolean) =>
    attendu === undefined || attendu === valeur;
  const actif =
    cible.formules.length > 0 ||
    cible.qualites.length > 0 ||
    cible.club !== undefined ||
    cible.joursArrivee.length > 0 ||
    cible.hebergements.length > 0 ||
    cible.besoinNavette !== undefined ||
    cible.sortieAgroforesterie !== undefined ||
    cible.apresMidiBogats !== undefined;
  if (!actif) return null;
  return (p) =>
    dans(cible.formules, p.formule) &&
    dans(cible.qualites, p.qualite) &&
    (cible.club === undefined || contient(p.club, cible.club)) &&
    dans(cible.joursArrivee, p.jourArrivee) &&
    dans(cible.hebergements, p.hebergement) &&
    oui(cible.besoinNavette, p.besoinNavette) &&
    oui(cible.sortieAgroforesterie, p.sortieAgroforesterie) &&
    oui(cible.apresMidiBogats, p.apresMidiBogats);
}

function fichesDossier(d: Dossier, cible: CibleInscrits): FicheRangee[] {
  const filtre = filtreDePersonne(cible);
  const retenus = filtre ? d.participants.filter(filtre) : d.participants;
  const du = montantDu(d.statut, d.montantTotalFcfa);
  const lien = lienSuivi();
  const variables = (
    prenom: string,
    nom: string,
    montant: string | null,
    participant: Participant | undefined,
  ): VariablesDestinataire => ({
    prenom,
    nom,
    reference: d.reference,
    formule: participant ? LIBELLES_CODE_FORMULE[participant.formule as CodeFormule] : null,
    montantDu: montant,
    statutPaiement: LIBELLES_STATUT_DOSSIER[d.statut],
    club: participant?.club ?? null,
    lienSuivi: lien,
  });
  const rang = (montant: string | null, ordre: string): Rang => ({
    priorite: priorite(d.statut, montant),
    date: d.createdAt.getTime(),
    ordre: `${d.id}:${ordre}`,
  });

  const fiches: FicheRangee[] = [];
  /** Participant réuni à la fiche du payeur : mêmes personne, contacts et accord. */
  let reuni: Participant | undefined;

  const payeurRetenu =
    cible.destinataires !== "PARTICIPANTS" && (!filtre || retenus.length > 0);
  if (payeurRetenu) {
    const lui = d.participants.find((p) => estLePayeur(p, d));
    // Deux accords différents ne se combinent pas : chaque fiche suit alors le sien.
    if (
      cible.destinataires === "TOUS" &&
      lui?.accordInformation === d.accordInformation &&
      retenus.includes(lui)
    ) {
      reuni = lui;
    }
    const unique = d.participants.length === 1 ? d.participants[0] : undefined;
    fiches.push({
      source: `payeur:${d.id}`,
      nomAffiche: afficher(d.payeurPrenoms, d.payeurNom),
      email: d.payeurEmail,
      telephone: d.payeurTelephone,
      accord: d.accordInformation,
      contacts: [d.payeurEmail, d.payeurTelephone],
      refus: false,
      variables: variables(d.payeurPrenoms, d.payeurNom, du, lui ?? unique),
      ...rang(du, "0"),
    });
  }

  if (cible.destinataires !== "PAYEURS") {
    for (const p of retenus) {
      if (p === reuni) continue;
      const montant = d.type === "GROUPE" && !estLePayeur(p, d) ? null : du;
      fiches.push({
        source: `participant:${p.id}`,
        nomAffiche: afficher(p.prenoms, p.nom),
        email: p.email,
        telephone: p.telephone,
        accord: p.accordInformation,
        contacts: [p.email, p.telephone],
        refus: false,
        variables: variables(p.prenoms, p.nom, montant, p),
        ...rang(montant, `1:${p.id}`),
      });
    }
  }
  return fiches;
}

async function fichesInscrits(
  cible: CibleInscrits,
  client: Prisma.TransactionClient,
): Promise<FicheRangee[]> {
  const dossiers = await client.dossierInscription.findMany({
    where: {
      statut: filtreStatuts(cible.statuts),
      ...(cible.typeDossier && { type: cible.typeDossier }),
    },
    include: { participants: { orderBy: { id: "asc" } } },
  });
  return dossiers.flatMap((d) => fichesDossier(d, cible));
}

// --- Clubs ---

async function fichesClubs(
  cible: CibleClubs,
  client: Prisma.TransactionClient,
): Promise<FicheRangee[]> {
  const clubs = await client.inscriptionClub.findMany({
    where: { statut: filtreStatuts(cible.statuts) },
  });
  const lien = lienSuivi();
  return clubs.map((c) => {
    const du = montantDu(c.statut, c.montantFcfa);
    return {
      source: `club:${c.id}`,
      nomAffiche: `${afficher(c.contactPrenoms, c.contactNom)} (${c.nomClub})`,
      email: c.contactEmail,
      telephone: c.contactTelephone,
      accord: c.accordInformation,
      contacts: [c.contactEmail, c.contactTelephone],
      refus: false,
      variables: {
        prenom: c.contactPrenoms,
        nom: c.contactNom,
        reference: c.reference,
        formule: null,
        montantDu: du,
        statutPaiement: LIBELLES_STATUT_DOSSIER[c.statut],
        club: c.nomClub,
        lienSuivi: lien,
      },
      priorite: priorite(c.statut, du),
      date: c.createdAt.getTime(),
      ordre: c.id,
    };
  });
}

// --- Comité ---

/** Ce qu'il faut lire d'un compte pour lui écrire, ou pour revérifier son refus. */
export const CHAMPS_COMPTE = {
  id: true,
  nom: true,
  email: true,
  rappelsCourriel: true,
  createdAt: true,
  profil: {
    select: { nom: true, prenoms: true, emailContact: true, telephone: true, whatsapp: true },
  },
} satisfies Prisma.CompteComiteSelect;
type Compte = Prisma.CompteComiteGetPayload<{ select: typeof CHAMPS_COMPTE }>;

export const contactsDuCompte = ({ email, profil }: Compte): (string | null)[] => [
  email,
  profil?.emailContact ?? null,
  profil?.whatsapp ?? null,
  profil?.telephone ?? null,
];

/** Préférence du compte : elle ne coupe que les e-mails, et que les siens. */
export const courrielsRefuses = (compte: Compte, canal: CanalMessage): boolean =>
  canal === "EMAIL" && !compte.rappelsCourriel;

function filtreComite(cible: CibleComite): Prisma.CompteComiteWhereInput {
  switch (cible.selection) {
    case "TOUS":
      return {};
    case "COMMISSION":
      return { appartenances: { some: { commission: cible.commission } } };
    case "RESPONSABLES":
      return { appartenances: { some: { role: "RESPONSABLE" } } };
    case "ROLE":
      return { role: cible.role };
  }
}

async function fichesComite(
  cible: CibleComite,
  { canal }: OptionsAudience,
  client: Prisma.TransactionClient,
): Promise<FicheRangee[]> {
  const comptes = await client.compteComite.findMany({
    where: { ...filtreComite(cible), actif: true },
    select: CHAMPS_COMPTE,
  });
  return comptes.map((compte) => {
    const prenom = renseigne(compte.profil?.prenoms) ?? compte.nom;
    const nom = renseigne(compte.profil?.nom);
    const contact = renseigne(compte.profil?.emailContact);
    return {
      source: `compte:${compte.id}`,
      // Sans prénoms au profil, `compte.nom` est déjà le nom complet.
      nomAffiche: renseigne(compte.profil?.prenoms) ? afficher(prenom, nom) : compte.nom,
      email: contact ?? compte.email,
      telephone: renseigne(compte.profil?.whatsapp) ?? renseigne(compte.profil?.telephone),
      accord: true,
      contacts: contactsDuCompte(compte),
      refus: courrielsRefuses(compte, canal),
      variables: {
        prenom,
        nom,
        reference: null,
        formule: null,
        montantDu: null,
        statutPaiement: null,
        club: null,
        lienSuivi: null,
      },
      priorite: 0,
      date: compte.createdAt.getTime(),
      ordre: compte.id,
    };
  });
}

// --- Audience ---

/**
 * Destinataires d'une cible, dédoublonnés, et personnes écartées avec leur motif. Ne
 * vérifie AUCUN droit : l'appelant l'a fait avec `peutEcrire(profil, cibleDroits(cible))`.
 */
export async function calculerAudience(
  cible: CibleAudience,
  options: OptionsAudience,
  client: Prisma.TransactionClient = db,
): Promise<ResultatAudience> {
  const fiches =
    cible.type === "INSCRITS"
      ? await fichesInscrits(cible, client)
      : cible.type === "CLUBS"
        ? await fichesClubs(cible, client)
        : await fichesComite(cible, options, client);
  fiches.sort(
    (a, b) => a.priorite - b.priorite || a.date - b.date || a.ordre.localeCompare(b.ordre),
  );

  const information = options.categorie === "INFORMATION";
  const desabonnes = information
    ? await contactsDesabonnes(
        fiches.flatMap((f) => f.contacts),
        client,
      )
    : new Set<string>();
  const desabonne = (fiche: Fiche) =>
    fiche.contacts.some((contact) => {
      const valeur = normaliserContact(contact);
      return valeur !== null && desabonnes.has(valeur);
    });

  const resultat: ResultatAudience = { destinataires: [], ecartes: [] };
  const pris = new Set<string>();
  for (const fiche of fiches) {
    const email = emailValide(fiche.email);
    const telephone = normaliserTelephone(fiche.telephone);
    const cle = options.canal === "EMAIL" ? email : telephone;
    const brut = options.canal === "EMAIL" ? fiche.email : fiche.telephone;
    // Dans l'ordre de `MOTIFS_ECART`. Une fiche écartée ne prend pas la clé de son groupe.
    // `refus` (préférence d'un compte) n'écarte que ce compte.
    const motif: MotifEcart | null =
      information && !fiche.accord
        ? "SANS_ACCORD"
        : information && (fiche.refus || desabonne(fiche))
          ? "DESABONNE"
          : !brut?.trim()
            ? "CONTACT_MANQUANT"
            : !cle
              ? "CONTACT_INVALIDE"
              : pris.has(cle)
                ? "DOUBLON"
                : options.requises?.some((nom) => !fiche.variables[nom]?.trim())
                  ? "DONNEE_MANQUANTE"
                  : null;
    const { source, nomAffiche, variables } = fiche;
    if (motif === null && cle) {
      pris.add(cle);
      resultat.destinataires.push({ cle, source, nomAffiche, email, telephone, variables });
    } else if (motif !== null) {
      resultat.ecartes.push({
        cle: source,
        nomAffiche,
        email: fiche.email,
        telephone: fiche.telephone,
        variables,
        motif,
      });
    }
  }
  return resultat;
}
