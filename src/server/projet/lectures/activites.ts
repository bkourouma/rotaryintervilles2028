// Listes d'activités : les miennes, le tableau d'une commission, la recherche.
// Chaque requête est restreinte aux commissions que le compte voit.
import type { Prisma } from "@/generated/prisma/client";
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { contient } from "@/server/admin/recherche";
import { db } from "@/server/db";

import {
  LIBELLES_STATUT_ACTIVITE,
  STATUTS_ACTIVITE,
  STATUTS_OUVERTS,
  type StatutActivite,
} from "../constantes";
import { aujourdhui } from "../dates";
import {
  commissionsVisibles,
  exiger,
  peutCreerActivite,
  peutVoirActivite,
  type Profil,
} from "../droits";
import { nomCommission, type CommissionId } from "../referentiel";
import { cleEtiquette } from "../validation/commun";
import type { FiltresActivites } from "../validation/lectures";
import { lireActivites, type LigneActivite, type ResumeActivite } from "./vues";

/** Activités dont le compte est responsable ou participant, par urgence. */
export async function mesActivites(
  profil: Profil,
  { inclureCloses }: { inclureCloses: boolean },
): Promise<{ activites: ResumeActivite[] }> {
  const activites = await lireActivites(
    {
      commission: { in: commissionsVisibles(profil) },
      OR: [{ responsableId: profil.id }, { participants: { some: { compteId: profil.id } } }],
      ...(!inclureCloses && { statut: { in: [...STATUTS_OUVERTS] } }),
    },
    aujourdhui(),
  );
  return { activites };
}

export interface Colonne {
  statut: StatutActivite;
  libelle: string;
  activites: ResumeActivite[];
}

export interface TableauCommission {
  commission: CommissionId;
  nom: string;
  colonnes: Colonne[];
  droits: { creer: boolean };
}

/** Une colonne par statut, vides comprises, chacune par urgence. */
export async function tableauCommission(
  profil: Profil,
  commission: CommissionId,
): Promise<TableauCommission> {
  exiger(peutVoirActivite(profil, { commission }));
  const activites = await lireActivites({ commission }, aujourdhui());
  return {
    commission,
    nom: nomCommission(commission),
    colonnes: STATUTS_ACTIVITE.map((statut) => ({
      statut,
      libelle: LIBELLES_STATUT_ACTIVITE[statut],
      activites: activites.filter((activite) => activite.statut === statut),
    })),
    droits: { creer: peutCreerActivite(profil, commission) },
  };
}

/**
 * Toutes les activités visibles qui passent les filtres, par urgence. Le texte est filtré
 * en mémoire (voir `server/admin/recherche.ts`).
 */
export async function activitesFiltrees(
  profil: Profil,
  filtres: Omit<FiltresActivites, "page" | "parPage">,
): Promise<ResumeActivite[]> {
  const jour = aujourdhui();
  const { commission, responsableId, statut, priorite, echeanceDu, echeanceAu } = filtres;
  const { enRetard, etiquette, texte, participantId } = filtres;
  const visibles: string[] = commissionsVisibles(profil);
  const et: Prisma.ActiviteWhereInput[] = [
    // Une commission demandée mais invisible donne une liste vide.
    { commission: { in: visibles.filter((c) => !commission || c === commission) } },
  ];
  if (responsableId) et.push({ responsableId });
  if (participantId) {
    et.push({
      OR: [
        { responsableId: participantId },
        { participants: { some: { compteId: participantId } } },
      ],
    });
  }
  if (statut) et.push({ statut });
  if (priorite) et.push({ priorite });
  if (echeanceDu) et.push({ echeance: { gte: echeanceDu } });
  if (echeanceAu) et.push({ echeance: { lte: echeanceAu } });
  if (enRetard) et.push({ statut: { in: [...STATUTS_OUVERTS] }, echeance: { lt: jour } });
  if (etiquette) et.push({ etiquettes: { some: { cle: cleEtiquette(etiquette) } } });

  if (!texte) return lireActivites({ AND: et }, jour);

  const retenues = new Set<string>();
  const candidates = await lireDescriptions({ AND: et });
  for (const { id, titre, description } of candidates) {
    if (contient(titre, texte) || contient(description ?? "", texte)) retenues.add(id);
  }
  return lireActivites({ AND: [...et, { id: { in: [...retenues] } }] }, jour);
}

function lireDescriptions(
  where: Prisma.ActiviteWhereInput,
): Promise<Pick<LigneActivite, "id" | "titre" | "description">[]> {
  return db.activite.findMany({ where, select: { id: true, titre: true, description: true } });
}

/** Plafond de sécurité de `activitesVisibles` ; le comité en est très loin. */
export const PLAFOND_ACTIVITES_VISIBLES = 5000;

export interface ActivitesVisibles {
  /** Par urgence, `PLAFOND_ACTIVITES_VISIBLES` au plus. */
  activites: ResumeActivite[];
  /** Nombre d'activités qui passent les filtres, avant plafond. */
  total: number;
  /** `true` : la liste est incomplète. */
  plafondAtteint: boolean;
}

/** `rechercherActivites` d'un seul tenant, pour la liste, le tableau et le calendrier. */
export async function activitesVisibles(
  profil: Profil,
  filtres: Omit<FiltresActivites, "page" | "parPage">,
  plafond: number = PLAFOND_ACTIVITES_VISIBLES,
): Promise<ActivitesVisibles> {
  const toutes = await activitesFiltrees(profil, filtres);
  return {
    activites: toutes.slice(0, plafond),
    total: toutes.length,
    plafondAtteint: toutes.length > plafond,
  };
}

export async function rechercherActivites(
  profil: Profil,
  { page, parPage, ...filtres }: FiltresActivites,
): Promise<Page<ResumeActivite>> {
  const toutes = await activitesFiltrees(profil, filtres);
  const { skip, take } = decalage({ page, parPage });
  return paginer(toutes.slice(skip, skip + take), toutes.length, { page, parPage });
}
