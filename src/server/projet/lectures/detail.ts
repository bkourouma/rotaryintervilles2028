// Détail complet d'une activité, avec son historique lisible et les actions permises.
// Les commentaires ont leur propre lecture.
import { db } from "@/server/db";

import { MESSAGES_ACTIVITE } from "../activites/commun";
import {
  LIBELLES_CHAMP_HISTORIQUE,
  LIBELLES_PRIORITE_ACTIVITE,
  LIBELLES_STATUT_ACTIVITE,
  STATUTS_ACTIVITE,
  type ChampHistorique,
  type PrioriteActivite,
  type StatutActivite,
} from "../constantes";
import { aujourdhui, estJour, formaterJour } from "../dates";
import {
  CHAMPS_DROITS_COMPTE_RENDU,
  commissionsVisibles,
  exigerVisible,
  peutChangerStatutActivite,
  peutCocherSousTache,
  peutCommenter,
  peutDeplacerActivite,
  peutGererSousTaches,
  peutJoindrePiece,
  peutModifierActivite,
  peutModifierAvancement,
  peutSupprimerPieceJointe,
  peutVoirActivite,
  peutVoirCompteRendu,
  type Profil,
} from "../droits";
import { nomCommission, type CommissionId } from "../referentiel";
import {
  CHAMPS_ACTIVITE,
  CHAMPS_JALON,
  CHAMPS_PERSONNE,
  resumer,
  vueJalon,
  type Personne,
  type ResumeActivite,
  type VueJalon,
} from "./vues";

export interface EntreeHistorique {
  id: string;
  le: Date;
  auteur: Personne;
  champ: string;
  libelle: string;
  avant: string | null;
  apres: string | null;
}

export interface PieceActivite {
  id: string;
  nomOrigine: string;
  typeMime: string;
  tailleOctets: number;
  auteur: Personne;
  createdAt: Date;
  peutSupprimer: boolean;
}

export interface DroitsActivite {
  modifier: boolean;
  /** Commissions vers lesquelles le compte peut déplacer l'activité. */
  deplacerVers: CommissionId[];
  /** Statuts que le compte peut donner, le statut actuel compris. */
  statutsPermis: StatutActivite[];
  modifierAvancement: boolean;
  cocherSousTaches: boolean;
  gererSousTaches: boolean;
  commenter: boolean;
  joindre: boolean;
}

export interface DetailActivite extends ResumeActivite {
  description: string | null;
  auteur: Personne;
  createdAt: Date;
  updatedAt: Date;
  clotureeLe: Date | null;
  listeSousTaches: {
    id: string;
    libelle: string;
    ordre: number;
    faite: boolean;
    faiteLe: Date | null;
    faitePar: Personne | null;
  }[];
  jalon: VueJalon | null;
  /** Compte rendu d'origine ; `null` s'il n'y en a pas ou si le compte ne le voit pas. */
  compteRendu: { id: string; titre: string; date: string } | null;
  piecesJointes: PieceActivite[];
  /** Du plus récent au plus ancien. */
  historique: EntreeHistorique[];
  droits: DroitsActivite;
}

export async function detailActivite(profil: Profil, id: string): Promise<DetailActivite> {
  const trouvee = await db.activite.findUnique({
    where: { id },
    select: {
      ...CHAMPS_ACTIVITE,
      createdAt: true,
      updatedAt: true,
      clotureeLe: true,
      auteur: { select: CHAMPS_PERSONNE },
      jalon: { select: CHAMPS_JALON },
      sousTaches: {
        select: {
          id: true,
          libelle: true,
          ordre: true,
          faite: true,
          faiteLe: true,
          faitePar: { select: CHAMPS_PERSONNE },
        },
        orderBy: [{ ordre: "asc" }, { id: "asc" }],
      },
      actionDecidee: {
        select: {
          compteRendu: {
            select: { id: true, titre: true, date: true, ...CHAMPS_DROITS_COMPTE_RENDU },
          },
        },
      },
      piecesJointes: {
        where: { supprimeeLe: null },
        select: {
          id: true,
          nomOrigine: true,
          typeMime: true,
          tailleOctets: true,
          auteurId: true,
          auteur: { select: CHAMPS_PERSONNE },
          createdAt: true,
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
      historique: {
        select: {
          id: true,
          champ: true,
          avant: true,
          apres: true,
          createdAt: true,
          auteur: { select: CHAMPS_PERSONNE },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      },
    },
  });
  const activite = exigerVisible(
    trouvee,
    (a) => peutVoirActivite(profil, a),
    MESSAGES_ACTIVITE.INTROUVABLE,
  );

  const resume = resumer(activite, aujourdhui());
  const droitsDe = {
    commission: activite.commission,
    statut: activite.statut,
    responsableId: activite.responsable?.id ?? null,
    participants: resume.participants.map((p) => ({ compteId: p.id })),
  };
  const origine = activite.actionDecidee?.compteRendu;

  return {
    ...resume,
    description: activite.description,
    auteur: activite.auteur,
    createdAt: activite.createdAt,
    updatedAt: activite.updatedAt,
    clotureeLe: activite.clotureeLe,
    listeSousTaches: activite.sousTaches,
    jalon: activite.jalon && vueJalon(activite.jalon, aujourdhui()),
    compteRendu:
      origine && peutVoirCompteRendu(profil, origine)
        ? { id: origine.id, titre: origine.titre, date: origine.date }
        : null,
    piecesJointes: activite.piecesJointes.map(({ auteurId, ...piece }) => ({
      ...piece,
      peutSupprimer: peutSupprimerPieceJointe(profil, {
        auteurId,
        supprimeeLe: null,
        activite: droitsDe,
      }),
    })),
    historique: await lisible(activite.historique),
    droits: {
      modifier: peutModifierActivite(profil, droitsDe),
      deplacerVers: commissionsVisibles(profil).filter(
        (c) => c !== activite.commission && peutDeplacerActivite(profil, droitsDe, c),
      ),
      statutsPermis: STATUTS_ACTIVITE.filter((statut) =>
        peutChangerStatutActivite(profil, droitsDe, statut),
      ),
      modifierAvancement: peutModifierAvancement(profil, droitsDe),
      cocherSousTaches: peutCocherSousTache(profil, droitsDe),
      gererSousTaches: peutGererSousTaches(profil, droitsDe),
      commenter: peutCommenter(profil, droitsDe),
      joindre: peutJoindrePiece(profil, { activite: droitsDe }),
    },
  };
}

interface LigneHistorique {
  id: string;
  champ: string;
  avant: string | null;
  apres: string | null;
  createdAt: Date;
  auteur: Personne;
}

const ids = (valeur: string | null) => valeur?.split(",") ?? [];

/** Remplace identifiants et codes par des noms et des libellés, en deux requêtes au plus. */
async function lisible(lignes: LigneHistorique[]): Promise<EntreeHistorique[]> {
  const cites = (...champs: ChampHistorique[]) => [
    ...new Set(
      lignes
        .filter((l) => (champs as string[]).includes(l.champ))
        .flatMap((l) => [...ids(l.avant), ...ids(l.apres)]),
    ),
  ];
  const comptes = cites("responsable", "participants");
  const jalons = cites("jalon");
  const [noms, titres] = await Promise.all([
    comptes.length
      ? db.compteComite.findMany({ where: { id: { in: comptes } }, select: CHAMPS_PERSONNE })
      : [],
    jalons.length
      ? db.jalon.findMany({ where: { id: { in: jalons } }, select: { id: true, titre: true } })
      : [],
  ]);
  const nomPar = new Map(noms.map((c) => [c.id, c.nom]));
  const titrePar = new Map(titres.map((j) => [j.id, j.titre]));

  const traduire = (champ: string, valeur: string | null): string | null => {
    if (valeur === null) return null;
    switch (champ) {
      case "responsable":
      case "participants":
        return ids(valeur)
          .map((id) => nomPar.get(id) ?? "Compte inconnu")
          .sort((a, b) => a.localeCompare(b, "fr"))
          .join(", ");
      case "jalon":
        return titrePar.get(valeur) ?? "Jalon supprimé";
      case "commission":
        return nomCommission(valeur);
      case "statut":
        return LIBELLES_STATUT_ACTIVITE[valeur as StatutActivite] ?? valeur;
      case "priorite":
        return LIBELLES_PRIORITE_ACTIVITE[valeur as PrioriteActivite] ?? valeur;
      case "avancement":
        return `${valeur} %`;
      case "dateDebut":
      case "echeance":
        return estJour(valeur) ? formaterJour(valeur) : valeur;
      default:
        return valeur;
    }
  };

  return lignes.map(({ id, champ, avant, apres, createdAt, auteur }) => ({
    id,
    le: createdAt,
    auteur,
    champ,
    libelle: LIBELLES_CHAMP_HISTORIQUE[champ as ChampHistorique] ?? champ,
    avant: traduire(champ, avant),
    apres: traduire(champ, apres),
  }));
}
