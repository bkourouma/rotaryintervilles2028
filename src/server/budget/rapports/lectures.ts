// Tableau de bord, trésorerie, situation par commission et compte rendu. Tout compte actif
// les lit ; le détail du sponsoring est retiré pour qui n'est pas habilité.
import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";

import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { ajouterJours, aujourdhui } from "@/server/projet/dates";
import { lireSeuil } from "@/server/projet/budget/approbations";
import { CHAMPS_DROITS_DEPENSE, etatApprobation, exiger } from "@/server/projet/droits";

import {
  composerCompteRendu,
  masquerDetail,
  taux,
  type CompteRendu,
  type RecettesRealisees,
} from "../calcul/compte-rendu";
import { chargerDonnees, type Donnees } from "../calcul/donnees";
import {
  etatDepenses,
  type CommissionDepenses,
  type DepenseASuivre,
  type SyntheseDepenses,
} from "../calcul/depenses";
import { encaissements } from "../calcul/recettes";
import { ID_EXERCICE_BUDGET } from "../constantes";
import { peutVoirDetailSponsoring, peutVoirRapports, type ProfilSponsoring } from "../droits";
import {
  MAX_MOIS_TRESORERIE,
  type periodeTresorerieSchema,
  type situationSchema,
} from "../validation";
import { infoArrete, type InfoArrete } from "./dernier-arrete";

export interface Taux {
  /** Payé sur prévu, en pourcentage entier ; `null` sans prévision. */
  tauxExecution: number | null;
  /** Engagé sur prévu. */
  tauxEngagement: number | null;
}

const tauxDe = (s: SyntheseDepenses): Taux => ({
  tauxExecution: taux(s.payeFcfa, s.prevuFcfa),
  tauxEngagement: taux(s.engageFcfa, s.prevuFcfa),
});

export interface Alertes {
  lignesDepassees: {
    ligneId: string;
    libelle: string;
    commission: string;
    commissionNom: string;
    depassementFcfa: number;
  }[];
  depensesEnAttente: { nombre: number; totalFcfa: number };
  recettesEnAttente: { nombre: number; totalFcfa: number };
  /** Sans nom ni montant. */
  versementsSponsorsEnAttente: { nombre: number };
  payeesPuisAnnulees: { totalFcfa: number; depenses: DepenseASuivre[] };
}

export interface TableauDeBord extends InfoArrete {
  recettes: RecettesRealisees & { prevuFcfa: number; tauxRealisation: number | null };
  depenses: SyntheseDepenses & Taux;
  soldes: {
    /** Encaissé moins payé. */
    realiseFcfa: number;
    /** Le même, moins l'engagé qui reste à payer. */
    apresEngagementsFcfa: number;
    /** Recettes prévues moins dépenses prévues. */
    previsionnelFcfa: number;
  };
  commissions: (Omit<CommissionDepenses, "lignes"> & Taux)[];
  alertes: Alertes;
}

export interface Tresorerie extends InfoArrete {
  /** Premier et dernier mois, « AAAA-MM ». */
  du: string;
  au: string;
  soldeOuvertureFcfa: number;
  mois: {
    mois: string;
    encaissementsFcfa: number;
    decaissementsFcfa: number;
    /** Solde cumulé à la fin du mois. */
    soldeFcfa: number;
  }[];
  totalEncaissementsFcfa: number;
  totalDecaissementsFcfa: number;
  soldeClotureFcfa: number;
}

export interface Situation extends InfoArrete {
  total: SyntheseDepenses & Taux;
  commissions: (CommissionDepenses & Taux)[];
}

/** Dernier jour que couvre un rapport « à ce jour ». */
function finDesDonnees(donnees: Donnees): string {
  const jours = [
    aujourdhui(),
    ...encaissements(donnees).encaissements.map((e) => e.date),
    ...donnees.lignes.flatMap((l) => l.depenses.map((d) => d.date)),
  ];
  return jours.reduce((a, b) => (a > b ? a : b));
}

/** Lit toutes les données dans une transaction, après le contrôle du droit. */
async function avecDonnees<T>(
  profil: ProfilSponsoring,
  rapport: (
    donnees: Donnees,
    info: (fin: string) => Promise<InfoArrete>,
    tx: Prisma.TransactionClient,
  ) => Promise<T>,
): Promise<T> {
  exiger(peutVoirRapports(profil));
  return db.$transaction(async (tx) => {
    const donnees = await chargerDonnees(tx);
    return rapport(donnees, (fin) => infoArrete(tx, donnees, fin), tx);
  });
}

export async function tableauDeBord(profil: ProfilSponsoring): Promise<TableauDeBord> {
  return avecDonnees(profil, async (donnees, info) => {
    const cr = masquerDetail(composerCompteRendu(donnees), peutVoirDetailSponsoring(profil));
    const { total } = cr.depenses;
    const enAttente = donnees.recettes.filter(
      (r) => r.valideeParId === null && r.annuleeLe === null,
    );
    const depensesEnAttente = cr.depenses.commissions
      .flatMap((c) => c.lignes.flatMap((l) => l.depenses))
      .filter((d) => !d.annulee && !d.validee);
    return {
      recettes: {
        ...cr.recettes,
        prevuFcfa: cr.prevuRealise.totalPrevuFcfa,
        tauxRealisation: cr.prevuRealise.tauxRealisation,
      },
      depenses: { ...total, ...tauxDe(total) },
      soldes: {
        realiseFcfa: cr.resultat.realiseFcfa,
        apresEngagementsFcfa: cr.resultat.apresEngagementsFcfa,
        previsionnelFcfa: cr.prevuRealise.totalPrevuFcfa - total.prevuFcfa,
      },
      commissions: cr.depenses.commissions.map((commission) => {
        const { lignes, ...synthese } = commission;
        void lignes;
        return { ...synthese, ...tauxDe(commission) };
      }),
      alertes: {
        lignesDepassees: cr.depenses.commissions.flatMap((c) =>
          c.lignes
            .filter((l) => l.resteFcfa < 0)
            .map((l) => ({
              ligneId: l.id,
              libelle: l.libelle,
              commission: c.commission,
              commissionNom: c.nom,
              depassementFcfa: -l.resteFcfa,
            })),
        ),
        depensesEnAttente: {
          nombre: depensesEnAttente.length,
          totalFcfa: total.enAttenteValidationFcfa,
        },
        recettesEnAttente: {
          nombre: enAttente.length,
          totalFcfa: enAttente.reduce((s, r) => s + r.montantFcfa, 0),
        },
        versementsSponsorsEnAttente: {
          nombre: donnees.versements.filter((v) => v.valideParId === null && v.annuleLe === null)
            .length,
        },
        payeesPuisAnnulees: cr.payeesPuisAnnulees,
      },
      ...(await info(finDesDonnees(donnees))),
    };
  });
}

const moisSuivant = (mois: string) => ajouterJours(`${mois}-28`, 7).slice(0, 7);

export async function tresorerie(
  profil: ProfilSponsoring,
  periode: z.output<typeof periodeTresorerieSchema>,
): Promise<Tresorerie> {
  return avecDonnees(profil, async (donnees, info, tx) => {
    const entrees = encaissements(donnees).encaissements;
    const sorties = etatDepenses(donnees).decaissements;
    const exercice = await tx.exerciceBudget.findUnique({ where: { id: ID_EXERCICE_BUDGET } });
    const jours = [...entrees, ...sorties].map((o) => o.date).sort();
    const courant = aujourdhui();
    const du = periode.du ?? (exercice?.dateDebut ?? jours[0] ?? courant).slice(0, 7);
    let au = periode.au ?? (exercice?.dateFin ?? jours.at(-1) ?? courant).slice(0, 7);
    if (au < du) au = du;

    const mois: string[] = [];
    for (let m = du; m <= au; m = moisSuivant(m)) {
      if (mois.length === MAX_MOIS_TRESORERIE) {
        throw new ErreurMetier(`La période dépasse ${MAX_MOIS_TRESORERIE} mois.`, "au");
      }
      mois.push(m);
    }
    const somme = (operations: { date: string; montantFcfa: number }[], m: string) =>
      operations.reduce((s, o) => (o.date.startsWith(m) ? s + o.montantFcfa : s), 0);
    const avant = (operations: { date: string; montantFcfa: number }[]) =>
      operations.reduce((s, o) => (o.date.slice(0, 7) < du ? s + o.montantFcfa : s), 0);

    const soldeOuvertureFcfa = avant(entrees) - avant(sorties);
    let solde = soldeOuvertureFcfa;
    const lignes = mois.map((m) => {
      const encaissementsFcfa = somme(entrees, m);
      const decaissementsFcfa = somme(sorties, m);
      solde += encaissementsFcfa - decaissementsFcfa;
      return { mois: m, encaissementsFcfa, decaissementsFcfa, soldeFcfa: solde };
    });
    return {
      du,
      au,
      soldeOuvertureFcfa,
      mois: lignes,
      totalEncaissementsFcfa: lignes.reduce((s, l) => s + l.encaissementsFcfa, 0),
      totalDecaissementsFcfa: lignes.reduce((s, l) => s + l.decaissementsFcfa, 0),
      soldeClotureFcfa: solde,
      ...(await info(ajouterJours(`${moisSuivant(au)}-01`, -1))),
    };
  });

}

/** Par dépense en attente, la règle `etatApprobation` de la gestion de projet. */
async function approbationsAttendues(tx: Prisma.TransactionClient) {
  const seuil = await lireSeuil(tx);
  const depenses = await tx.depense.findMany({
    where: { valideeParId: null, annuleeLe: null },
    select: { id: true, ...CHAMPS_DROITS_DEPENSE },
  });
  return new Map(
    depenses.map((d) => [d.id, etatApprobation(d, seuil).administrateurRequis]),
  );
}

export async function situationParCommission(
  profil: ProfilSponsoring,
  { commission }: z.output<typeof situationSchema>,
): Promise<Situation> {
  return avecDonnees(profil, async (donnees, info, tx) => {
    const etat = etatDepenses(donnees);
    const attendues = await approbationsAttendues(tx);
    const commissions = etat.commissions
      .filter((c) => !commission || c.commission === commission)
      .map((c) => ({
        ...c,
        ...tauxDe(c),
        lignes: c.lignes.map((ligne) => ({
          ...ligne,
          depenses: ligne.depenses.map((d) => {
            const administrateurRequis = attendues.get(d.id);
            return administrateurRequis === undefined ? d : { ...d, administrateurRequis };
          }),
        })),
      }));
    const total = commission ? commissions[0] : etat.total;
    const {
      prevuFcfa,
      engageFcfa,
      payeFcfa,
      resteFcfa,
      resteAPayerFcfa,
      enAttenteValidationFcfa,
      annuleFcfa,
    } = total;
    const synthese = {
      prevuFcfa,
      engageFcfa,
      payeFcfa,
      resteFcfa,
      resteAPayerFcfa,
      enAttenteValidationFcfa,
      annuleFcfa,
    };
    return {
      total: { ...synthese, ...tauxDe(synthese) },
      commissions,
      ...(await info(finDesDonnees(donnees))),
    };
  });
}

export async function compteRendu(
  profil: ProfilSponsoring,
): Promise<{ compteRendu: CompteRendu } & InfoArrete> {
  return avecDonnees(profil, async (donnees, info) => ({
    compteRendu: masquerDetail(composerCompteRendu(donnees), peutVoirDetailSponsoring(profil)),
    ...(await info(finDesDonnees(donnees))),
  }));
}
