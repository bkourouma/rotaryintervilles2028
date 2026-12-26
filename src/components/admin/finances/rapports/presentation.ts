// Ce que montrent les tableaux du compte rendu, à partir des SEULS champs rendus par le
// serveur : rien n’est additionné ni recalculé ici. Un nombre que le serveur ne donne pas
// reste absent de l’écran. Module pur.
import type { ReactNode } from "react";

import { formatDate } from "@/components/admin/format";
import type { CompteRendu, LignePrevuRealise } from "@/server/budget/calcul/compte-rendu";
import { LIBELLES_TYPE_RECETTE_PREVUE } from "@/server/budget/constantes";
import type { InfoArrete } from "@/server/budget/rapports/dernier-arrete";

/** Un montant, un texte court, ou `null` : sans objet pour cette ligne. */
export type Cellule = { montantFcfa: number } | { texte: string } | null;

export interface LigneMontants {
  cle: string;
  libelle: string;
  /** Le libellé mène à cet écran. */
  href?: string;
  /** Sur toute la largeur, sous la ligne. */
  complement?: ReactNode;
  /** Sous le libellé. */
  detail?: string;
  /** Repère écrit à côté du libellé. */
  alerte?: string;
  /** Une par colonne, dans l’ordre. */
  cellules: readonly Cellule[];
}

export interface GroupeMontants extends LigneMontants {
  lignes: readonly LigneMontants[];
}

const montant = (montantFcfa: number): Cellule => ({ montantFcfa });

/** « 3 mars 2027 », à partir d’un jour « AAAA-MM-JJ ». */
export function formatJour(jour: string): string {
  return formatDate(new Date(`${jour}T00:00:00Z`));
}

/** Ce que couvre le compte rendu. */
export function libellePeriode({ jusquAu }: Pick<CompteRendu, "jusquAu">): string {
  return jusquAu === null
    ? "Toutes les opérations enregistrées à ce jour."
    : `Opérations datées jusqu’au ${formatJour(jusquAu)} inclus.`;
}

/**
 * Place du compte rendu courant par rapport au dernier arrêté. Le serveur ne garantit pas
 * l’identité des chiffres quand rien n’a été repéré : la phrase ne la promet pas non plus.
 */
export function mentionArrete({ dernierArrete, posterieurAuDernierArrete }: InfoArrete): string {
  if (!dernierArrete) return "Les comptes n’ont pas encore été arrêtés.";
  const jour = formatJour(dernierArrete.date);
  return posterieurAuDernierArrete
    ? `Postérieur au dernier arrêté des comptes, daté du ${jour}\u00A0: des opérations ont pu être ajoutées ou modifiées depuis.`
    : `Dernier arrêté des comptes\u00A0: ${jour}. Aucune opération plus récente n’a été repérée.`;
}

/** Rien de prévu, rien d’enregistré : il n’y a pas encore de compte à rendre. */
export function estVide({
  prevuRealise,
  horsTresorerie,
  depenses,
}: Pick<CompteRendu, "prevuRealise" | "horsTresorerie" | "depenses">): boolean {
  return (
    prevuRealise.totalPrevuFcfa === 0 &&
    prevuRealise.totalRealiseFcfa === 0 &&
    horsTresorerie.apportsEnNature.totalFcfa === 0 &&
    horsTresorerie.encaisseSurAnnules.totalFcfa === 0 &&
    depenses.commissions.length === 0
  );
}

// --- Recettes : prévu, réalisé, taux ---

function cellulesRecette(
  ligne: Pick<LignePrevuRealise, "prevuFcfa" | "realiseFcfa" | "tauxRealisation">,
): Cellule[] {
  return [montant(ligne.prevuFcfa), montant(ligne.realiseFcfa), celluleTaux(ligne.tauxRealisation)];
}

const celluleTaux = (taux: number | null): Cellule =>
  taux === null ? null : { texte: `${taux}\u00A0%` };

export function groupesRecettes({ recettes, prevuRealise }: CompteRendu): GroupeMontants[] {
  const duType = (type: LignePrevuRealise["type"]) =>
    prevuRealise.lignes.filter((l) => l.type === type);
  const lignes = (type: LignePrevuRealise["type"]): LigneMontants[] =>
    duType(type).map((l) => ({
      cle: l.formule ?? l.categorieId ?? l.type,
      libelle: l.libelle,
      cellules: cellulesRecette(l),
    }));
  /** Le serveur donne le prévu ligne par ligne, sans sous-total : on renvoie au détail. */
  const entete = (
    type: "INSCRIPTION" | "AUTRE",
    totalFcfa: number,
    renvoi: string,
    detail: LigneMontants[],
  ): GroupeMontants => ({
    cle: type,
    libelle: LIBELLES_TYPE_RECETTE_PREVUE[type],
    cellules: [detail.length > 0 ? { texte: renvoi } : null, montant(totalFcfa), null],
    lignes: detail,
  });
  const simple = (
    type: "COTISATION_CLUB" | "SPONSORING",
    detail: LigneMontants[],
  ): GroupeMontants[] =>
    duType(type).map((l) => ({
      cle: type,
      libelle: l.libelle,
      cellules: cellulesRecette(l),
      lignes: detail,
    }));

  const { parEntreprise } = recettes.sponsoring;
  return [
    entete("INSCRIPTION", recettes.inscriptions.totalFcfa, "Par formule", [
      ...lignes("INSCRIPTION"),
      {
        cle: "trop-percu",
        libelle: "Trop-perçu",
        detail: "Reçu au-delà du montant dû, compté dans les recettes.",
        cellules: [null, montant(prevuRealise.tropPercuFcfa), null],
      },
    ]),
    ...simple("COTISATION_CLUB", []),
    // Clé absente pour un compte non habilité : le total seul, sans aucun nom.
    ...simple(
      "SPONSORING",
      (parEntreprise ?? []).map((e) => ({
        cle: e.entrepriseId,
        libelle: e.nom,
        cellules: [null, montant(e.montantFcfa), null],
      })),
    ),
    entete("AUTRE", recettes.autres.totalFcfa, "Par catégorie", lignes("AUTRE")),
  ];
}

export function totalRecettes({ prevuRealise: p }: CompteRendu): LigneMontants {
  return {
    cle: "total",
    libelle: "Total des recettes",
    cellules: cellulesRecette({
      prevuFcfa: p.totalPrevuFcfa,
      realiseFcfa: p.totalRealiseFcfa,
      tauxRealisation: p.tauxRealisation,
    }),
  };
}

// --- Dépenses : prévu, engagé, payé, reste ---

type Synthese = CompteRendu["depenses"]["total"];

const cellulesDepense = (s: Synthese): Cellule[] =>
  [s.prevuFcfa, s.engageFcfa, s.payeFcfa, s.resteFcfa].map(montant);

export function groupesDepenses({ depenses }: CompteRendu): GroupeMontants[] {
  return depenses.commissions.map((c) => ({
    cle: c.commission,
    libelle: c.nom,
    cellules: cellulesDepense(c),
    lignes: c.lignes.map((l) => ({
      cle: l.id,
      libelle: l.libelle,
      alerte: l.resteFcfa < 0 ? "Dépassement" : undefined,
      cellules: cellulesDepense(l),
    })),
  }));
}

export function totalDepenses({ depenses }: CompteRendu): LigneMontants {
  return {
    cle: "total",
    libelle: "Total des dépenses",
    cellules: cellulesDepense(depenses.total),
  };
}

/** Une dépense annulée mais remboursée reste dans le payé : à dire, sinon payé > engagé étonne. */
export function payeAvecRemboursement({ depenses }: CompteRendu): boolean {
  return depenses.commissions.some((c) =>
    c.lignes.some((l) => l.depenses.some((d) => d.annulee && d.rembourseFcfa > 0)),
  );
}

/** Colonnes : montant payé, remboursé, reste à récupérer. */
export function groupesASuivre({ payeesPuisAnnulees }: CompteRendu): GroupeMontants[] {
  return payeesPuisAnnulees.depenses.map((d) => ({
    cle: d.depenseId,
    libelle: d.libelle,
    detail: `${d.commissionNom}. Payée le ${formatJour(d.payeeLe)}, annulée le ${formatJour(d.annuleeLe)}.`,
    cellules: [d.montantFcfa, d.rembourseFcfa, d.resteARembourserFcfa].map(montant),
    lignes: [],
  }));
}

export function totalASuivre({ payeesPuisAnnulees }: CompteRendu): LigneMontants {
  return {
    cle: "total",
    libelle: "Total à récupérer",
    cellules: [null, null, montant(payeesPuisAnnulees.totalFcfa)],
  };
}

// --- Hors trésorerie : une seule colonne ---

export function groupesHorsTresorerie({ horsTresorerie }: CompteRendu): GroupeMontants[] {
  const { apportsEnNature, encaisseSurAnnules } = horsTresorerie;
  return [
    {
      cle: "apports",
      libelle: "Apports en nature",
      detail: "Valeur estimée, sans entrée d’argent.",
      cellules: [montant(apportsEnNature.totalFcfa)],
      lignes: (apportsEnNature.parEntreprise ?? []).map((e) => ({
        cle: e.entrepriseId,
        libelle: e.nom,
        cellules: [montant(e.montantFcfa)],
      })),
    },
    {
      cle: "annules",
      libelle: "Encaissé sur des dossiers annulés",
      detail: "À étudier.",
      cellules: [montant(encaisseSurAnnules.totalFcfa)],
      lignes: [
        {
          cle: "inscriptions",
          libelle: LIBELLES_TYPE_RECETTE_PREVUE.INSCRIPTION,
          cellules: [montant(encaisseSurAnnules.inscriptionsFcfa)],
        },
        {
          cle: "cotisations",
          libelle: LIBELLES_TYPE_RECETTE_PREVUE.COTISATION_CLUB,
          cellules: [montant(encaisseSurAnnules.cotisationsFcfa)],
        },
      ],
    },
  ];
}

/** Vrai si la page porte des noms d’entreprises : son lecteur doit le savoir avant de l’imprimer. */
export function detailParEntreprise({ recettes, horsTresorerie }: CompteRendu): boolean {
  return (
    (recettes.sponsoring.parEntreprise?.length ?? 0) > 0 ||
    (horsTresorerie.apportsEnNature.parEntreprise?.length ?? 0) > 0
  );
}
