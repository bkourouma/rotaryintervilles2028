// Recherche, filtres et fiche des entreprises.
import type { Prisma } from "@/generated/prisma/client";
import { contient, normaliser, personneCorrespond } from "@/server/admin/recherche";
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { aujourdhui } from "@/server/projet/dates";
import { exiger } from "@/server/projet/droits";
import { listerProfils } from "@/server/projet/profil";
import type { FormatInteret } from "@/server/validation/constantes";

import type { EtapeSponsor, OrigineEntreprise } from "../constantes";
import {
  peutEtreCharge,
  peutVoirSponsors,
  versProfilSponsoring,
  type ProfilSponsoring,
} from "../droits";
import type { FiltresEntreprises, FiltresExport } from "../validation/entreprises";
import { MESSAGES_ENTREPRISE } from "./commun";

export interface Porteur {
  id: string;
  nom: string;
  /** `false` : compte désactivé ou habilitation retirée, il ne reçoit plus les relances. */
  aAcces: boolean;
}

const CHAMPS_PORTEUR = {
  select: { id: true, nom: true, role: true, actif: true, sponsoring: true },
} as const;

type LigneCompte = Prisma.CompteComiteGetPayload<typeof CHAMPS_PORTEUR>;

function vuePorteur(compte: LigneCompte | null): Porteur | null {
  if (!compte) return null;
  const { id, nom } = compte;
  const profil = { ...compte, tresorerie: false, appartenances: [] };
  return { id, nom, aAcces: peutEtreCharge(profil) };
}

/** Comptes qu'on peut choisir comme porteur d'un dossier ou responsable. */
export async function listerPorteurs(
  profil: ProfilSponsoring,
): Promise<{ porteurs: { id: string; nom: string }[] }> {
  exiger(peutVoirSponsors(profil));
  const porteurs = (await listerProfils())
    .filter((p) => peutEtreCharge(versProfilSponsoring(p)))
    .map(({ id, nom }) => ({ id, nom }));
  return { porteurs };
}

const relancesDues = (jour: string) => ({ relanceLe: { lte: jour }, relanceFaiteLe: null });

/** Entreprises retenues par les filtres, par nom. Partagé avec l'export. */
export async function chercherEntreprises(filtres: FiltresExport, profil: ProfilSponsoring) {
  exiger(peutVoirSponsors(profil));
  const jour = aujourdhui();
  const lignes = await db.entreprise.findMany({
    where: {
      etape: filtres.etape,
      porteurId: filtres.porteurId,
      ...(filtres.format && { engagement: { is: { format: filtres.format } } }),
      ...(filtres.relanceDue && { echanges: { some: relancesDues(jour) } }),
    },
    include: {
      porteur: CHAMPS_PORTEUR,
      engagement: { select: { format: true } },
      contacts: { orderBy: [{ principal: "desc" }, { createdAt: "asc" }, { id: "asc" }] },
      _count: { select: { echanges: { where: relancesDues(jour) } } },
    },
  });
  const { secteur, recherche } = filtres;
  // Casse et accents repliés en mémoire : voir `@/server/admin/recherche`.
  return lignes
    .filter(
      (e) =>
        (secteur === undefined || normaliser(e.secteur ?? "") === normaliser(secteur)) &&
        (recherche === undefined ||
          [e.raisonSociale, e.nomPublic, e.secteur, e.adresse, e.notes].some(
            (v) => v !== null && contient(v, recherche),
          ) ||
          e.contacts.some((c) =>
            personneCorrespond(
              {
                nom: c.nom,
                prenoms: c.prenoms ?? "",
                email: c.email ?? "",
                telephone: c.telephone ?? "",
              },
              recherche,
            ),
          )),
    )
    .sort(
      (a, b) =>
        a.raisonSociale.localeCompare(b.raisonSociale, "fr") || a.id.localeCompare(b.id),
    );
}

export interface ResumeEntreprise {
  id: string;
  raisonSociale: string;
  nomPublic: string | null;
  secteur: string | null;
  origine: OrigineEntreprise;
  etape: EtapeSponsor;
  etapeLe: Date;
  porteur: Porteur | null;
  /** Format de l'engagement, s'il est enregistré. */
  format: FormatInteret | null;
  contactPrincipal: {
    nom: string;
    prenoms: string | null;
    email: string | null;
    telephone: string | null;
  } | null;
  relanceDue: boolean;
}

export async function listerEntreprises(
  filtres: FiltresEntreprises,
  profil: ProfilSponsoring,
): Promise<Page<ResumeEntreprise>> {
  const lignes = await chercherEntreprises(filtres, profil);
  const { skip, take } = decalage(filtres);
  const elements = lignes.slice(skip, skip + take).map((e): ResumeEntreprise => {
    const principal = e.contacts.find((c) => c.principal);
    return {
      id: e.id,
      raisonSociale: e.raisonSociale,
      nomPublic: e.nomPublic,
      secteur: e.secteur,
      origine: e.origine,
      etape: e.etape,
      etapeLe: e.etapeLe,
      porteur: vuePorteur(e.porteur),
      format: e.engagement?.format ?? null,
      contactPrincipal: principal
        ? {
            nom: principal.nom,
            prenoms: principal.prenoms,
            email: principal.email,
            telephone: principal.telephone,
          }
        : null,
      relanceDue: e._count.echanges > 0,
    };
  });
  return paginer(elements, lignes.length, filtres);
}

export interface FicheEntreprise {
  id: string;
  raisonSociale: string;
  nomPublic: string | null;
  secteur: string | null;
  siteWeb: string | null;
  adresse: string | null;
  notes: string | null;
  origine: OrigineEntreprise;
  porteur: Porteur | null;
  etape: EtapeSponsor;
  etapeLe: Date;
  masqueeDuSite: boolean;
  ordreAffichage: number;
  aUnLogo: boolean;
  /** Logo invisible sur fond blanc ; absent : pas de logo ou non mesuré. */
  logoTresClair?: boolean;
  createdAt: Date;
  updatedAt: Date;
  /** Le contact principal d'abord. */
  contacts: {
    id: string;
    nom: string;
    prenoms: string | null;
    fonction: string | null;
    email: string | null;
    telephone: string | null;
    principal: boolean;
  }[];
  /** Du plus récent au plus ancien ; `avant` absent : création. */
  historique: {
    id: string;
    auteur: string;
    avant: EtapeSponsor | null;
    apres: EtapeSponsor;
    motif: string | null;
    le: Date;
  }[];
  /** Demandes du formulaire public rattachées. */
  demandes: {
    demandeId: string;
    formatInteret: FormatInteret;
    message: string;
    recueLe: Date;
    convertieLe: Date;
  }[];
}

export async function lireEntreprise(
  id: string,
  profil: ProfilSponsoring,
): Promise<{ entreprise: FicheEntreprise }> {
  exiger(peutVoirSponsors(profil));
  const e = await db.entreprise.findUnique({
    where: { id },
    include: {
      porteur: CHAMPS_PORTEUR,
      logo: { select: { id: true, tresClair: true } },
      contacts: { orderBy: [{ principal: "desc" }, { createdAt: "asc" }, { id: "asc" }] },
      changements: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: { auteur: { select: { nom: true } } },
      },
      conversions: { orderBy: { createdAt: "desc" }, include: { demande: true } },
    },
  });
  if (!e) throw new ErreurMetier(MESSAGES_ENTREPRISE.INTROUVABLE);
  return {
    entreprise: {
      id: e.id,
      raisonSociale: e.raisonSociale,
      nomPublic: e.nomPublic,
      secteur: e.secteur,
      siteWeb: e.siteWeb,
      adresse: e.adresse,
      notes: e.notes,
      origine: e.origine,
      porteur: vuePorteur(e.porteur),
      etape: e.etape,
      etapeLe: e.etapeLe,
      masqueeDuSite: e.masqueeDuSite,
      ordreAffichage: e.ordreAffichage,
      aUnLogo: e.logo !== null,
      ...(typeof e.logo?.tresClair === "boolean" && { logoTresClair: e.logo.tresClair }),
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
      contacts: e.contacts.map((c) => ({
        id: c.id,
        nom: c.nom,
        prenoms: c.prenoms,
        fonction: c.fonction,
        email: c.email,
        telephone: c.telephone,
        principal: c.principal,
      })),
      historique: e.changements.map((h) => ({
        id: h.id,
        auteur: h.auteur.nom,
        avant: h.avant,
        apres: h.apres,
        motif: h.motif,
        le: h.createdAt,
      })),
      demandes: e.conversions.map((c) => ({
        demandeId: c.demandeId,
        formatInteret: c.demande.formatInteret,
        message: c.demande.message,
        recueLe: c.demande.createdAt,
        convertieLe: c.createdAt,
      })),
    },
  };
}
