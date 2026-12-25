// Recherche, listes et détail. Toute requête commence par `filtreDocumentsVisibles` ou
// `filtreCorbeille` : totaux et compteurs ne portent que sur ce que le compte voit.
import type { Prisma } from "@/generated/prisma/client";
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { contient } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { exiger, exigerVisible } from "@/server/projet/droits";
import { listerProfils, type Profil } from "@/server/projet/profil";
import { IDS_COMMISSION } from "@/server/projet/referentiel";
import { TYPES_FICHIER } from "@/server/projet/stockage/types";

import {
  STATUTS_DOCUMENT,
  visibilitesPossibles,
  type StatutDocument,
  type VisibiliteDocument,
} from "../constantes";
import {
  CHAMPS_DROITS_DOCUMENT,
  filtreCorbeille,
  filtreDocumentsVisibles,
  finDeCorbeille,
  peutAjouterVersion,
  peutChangerStatutDocument,
  peutChangerVisibilite,
  peutDelierDocument,
  peutDeplacerDocument,
  peutDeposerAvecVisibilite,
  peutModifierDocument,
  peutPurgerDocument,
  peutRestaurerDocument,
  peutSupprimerDocument,
  peutVoirDocument,
  peutVoirEspace,
  peutVoirJournalDocument,
} from "../droits";
import { cibleVisible, COLONNE_CIBLE, exigerCible } from "../services/cibles";
import { MESSAGES_DOCUMENT } from "../services/commun";
import { libelleLien } from "../services/liens";
import type { TypeCible } from "../validation/documents";
import { DOSSIER_RACINE, type RechercheDocuments, type TriDocument } from "../validation/lectures";
import {
  CHAMPS_PERSONNE,
  CHAMPS_RESUME,
  CHAMPS_VERSION,
  resumer,
  vueEspace,
  vueVersion,
  type Espace,
  type Personne,
  type ResumeDocument,
  type VueVersion,
} from "./vues";

type Pagination = { page: number; parPage: number };

const ORDRES: Record<TriDocument, Prisma.DocumentOrderByWithRelationInput[]> = {
  MODIFICATION: [{ updatedAt: "desc" }, { id: "desc" }],
  DEPOT: [{ createdAt: "desc" }, { id: "desc" }],
  ANCIENNETE: [{ createdAt: "asc" }, { id: "asc" }],
  // Retrié en mémoire : SQLite classerait « é » après « z ».
  TITRE: [{ id: "asc" }],
};

/**
 * Documents visibles qui passent les filtres. Le texte et le type de la version courante
 * sont filtrés en mémoire (voir `server/admin/recherche.ts`).
 */
export async function rechercherDocuments(
  { page, parPage, tri = "MODIFICATION", ...filtres }: RechercheDocuments,
  profil: Profil,
): Promise<Page<ResumeDocument>> {
  const { texte, espace, dossierId, auteurId, type, statut, du, au } = filtres;
  const et: Prisma.DocumentWhereInput[] = [filtreDocumentsVisibles(profil)];
  if (espace !== undefined) et.push({ commission: espace });
  if (dossierId) {
    et.push({ dossierId: dossierId === DOSSIER_RACINE ? null : dossierId });
    // Le classement d'un espace qu'on ne parcourt pas ne se devine pas par ce filtre.
    const dossier =
      dossierId === DOSSIER_RACINE
        ? null
        : await db.dossierDocument.findUnique({ where: { id: dossierId } });
    if (dossier && !peutVoirEspace(profil, dossier)) et.push({ id: { in: [] } });
  }
  if (auteurId) et.push({ auteurId });
  if (statut) et.push({ statut });
  if (du) et.push({ createdAt: { gte: new Date(`${du}T00:00:00.000Z`) } });
  if (au) et.push({ createdAt: { lte: new Date(`${au}T23:59:59.999Z`) } });

  const lignes = await db.document.findMany({
    where: { AND: et },
    orderBy: ORDRES[tri],
    select: CHAMPS_RESUME,
  });
  const retenues = lignes.filter((ligne) => {
    const fichier = ligne.versions[0]?.fichier;
    if (type && fichier?.typeMime !== TYPES_FICHIER[type].mime) return false;
    return (
      !texte ||
      [
        ligne.titre,
        ligne.description ?? "",
        fichier?.nomOrigine ?? "",
        ...ligne.etiquettes.map(({ libelle }) => libelle),
      ].some((valeur) => contient(valeur, texte))
    );
  });
  if (tri === "TITRE") retenues.sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
  const { skip, take } = decalage({ page, parPage });
  return paginer(
    retenues.slice(skip, skip + take).map((ligne) => resumer(profil, ligne)),
    retenues.length,
    { page, parPage },
  );
}

export async function documentsRecents(
  { nombre }: { nombre: number },
  profil: Profil,
): Promise<{ documents: ResumeDocument[] }> {
  const lignes = await db.document.findMany({
    where: filtreDocumentsVisibles(profil),
    orderBy: ORDRES.MODIFICATION,
    take: nombre,
    select: CHAMPS_RESUME,
  });
  return { documents: lignes.map((ligne) => resumer(profil, ligne)) };
}

/** Documents déposés par le compte, parmi ceux qu'il voit encore. */
export async function mesDocuments(
  { page, parPage }: Pagination,
  profil: Profil,
): Promise<Page<ResumeDocument>> {
  const where = { AND: [filtreDocumentsVisibles(profil), { auteurId: profil.id }] };
  const [lignes, total] = await db.$transaction([
    db.document.findMany({
      where,
      orderBy: ORDRES.MODIFICATION,
      ...decalage({ page, parPage }),
      select: CHAMPS_RESUME,
    }),
    db.document.count({ where }),
  ]);
  return paginer(
    lignes.map((ligne) => resumer(profil, ligne)),
    total,
    { page, parPage },
  );
}

export interface LienVisible {
  type: TypeCible;
  cibleId: string;
  titre: string;
  /** Nature du lien ; vers une dépense : référence, pas un justificatif. */
  libelle: string;
  droits: { delier: boolean };
}

export interface DetailDocument extends ResumeDocument {
  dossier: { id: string; nom: string } | null;
  versions: VueVersion[];
  liens: LienVisible[];
  /** Comptes nommés : seulement pour qui peut changer la visibilité, sinon `null`. */
  acces: Personne[] | null;
  /** Espaces où le document peut être rangé (`deplacerDocument`). */
  destinations: Espace[];
  visibilitesPossibles: VisibiliteDocument[];
  statutsPossibles: readonly StatutDocument[];
  droits: {
    modifier: boolean;
    ajouterVersion: boolean;
    deplacer: boolean;
    changerStatut: boolean;
    changerVisibilite: boolean;
    supprimer: boolean;
    voirJournal: boolean;
  };
}

export async function detailDocument(
  id: string,
  profil: Profil,
): Promise<{ document: DetailDocument }> {
  const lu = await db.document.findUnique({
    where: { id },
    select: {
      ...CHAMPS_RESUME,
      ...CHAMPS_DROITS_DOCUMENT,
      acces: { select: { compteId: true, compte: { select: CHAMPS_PERSONNE } } },
      versions: { select: CHAMPS_VERSION, orderBy: { numero: "desc" } },
      dossier: { select: { id: true, nom: true, commission: true } },
      liens: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { activiteId: true, compteRenduId: true, depenseId: true },
      },
    },
  });
  const document = exigerVisible(
    lu,
    (d) => peutVoirDocument(profil, d),
    MESSAGES_DOCUMENT.INTROUVABLE,
  );

  const liens: LienVisible[] = [];
  for (const { activiteId, compteRenduId, depenseId } of document.liens) {
    const [type, cibleId]: [TypeCible, string] = activiteId
      ? ["activite", activiteId]
      : compteRenduId
        ? ["compteRendu", compteRenduId]
        : ["depense", depenseId!];
    const cible = await cibleVisible(db, profil, type, cibleId);
    if (cible) {
      const delier = peutDelierDocument(profil, document, cible.parent);
      const libelle = libelleLien(type);
      liens.push({ type, cibleId, titre: cible.titre, libelle, droits: { delier } });
    }
  }

  const changerVisibilite = peutChangerVisibilite(profil, document);
  const changerStatut = peutChangerStatutDocument(profil, document);
  const { dossier, commission } = document;
  const destinations = [null, ...IDS_COMMISSION]
    .filter((vers) => peutDeplacerDocument(profil, document, { commission: vers }))
    .map(vueEspace);
  return {
    document: {
      ...resumer(profil, document),
      dossier:
        dossier && peutVoirEspace(profil, dossier)
          ? { id: dossier.id, nom: dossier.nom }
          : null,
      versions: document.versions.map((version) => vueVersion(document.id, version)),
      liens,
      acces: changerVisibilite ? document.acces.map(({ compte }) => compte) : null,
      destinations,
      visibilitesPossibles: changerVisibilite ? visibilitesPossibles(commission) : [],
      statutsPossibles: changerStatut ? STATUTS_DOCUMENT : [],
      droits: {
        modifier: peutModifierDocument(profil, document),
        ajouterVersion: peutAjouterVersion(profil, document),
        deplacer: destinations.length > 0,
        changerStatut,
        changerVisibilite,
        supprimer: peutSupprimerDocument(profil, document),
        voirJournal: peutVoirJournalDocument(profil, document),
      },
    },
  };
}

export interface DocumentEnCorbeille {
  id: string;
  titre: string;
  espace: Espace;
  supprimeLe: Date;
  supprimePar: Personne | null;
  /** Dernier jour où il peut être restauré, « AAAA-MM-JJ ». */
  restaurableJusquau: string;
  droits: { restaurer: boolean; purger: boolean };
}

export async function corbeilleDocuments(
  { page, parPage }: Pagination,
  profil: Profil,
): Promise<Page<DocumentEnCorbeille>> {
  const where = filtreCorbeille(profil);
  const [lignes, total] = await db.$transaction([
    db.document.findMany({
      where,
      orderBy: [{ supprimeLe: "desc" }, { id: "desc" }],
      ...decalage({ page, parPage }),
      select: {
        id: true,
        titre: true,
        ...CHAMPS_DROITS_DOCUMENT,
        supprimePar: { select: CHAMPS_PERSONNE },
      },
    }),
    db.document.count({ where }),
  ]);
  return paginer(
    lignes.map((ligne) => ({
      id: ligne.id,
      titre: ligne.titre,
      espace: vueEspace(ligne.commission),
      supprimeLe: ligne.supprimeLe!,
      supprimePar: ligne.supprimePar,
      restaurableJusquau: finDeCorbeille(ligne.supprimeLe!),
      droits: {
        restaurer: peutRestaurerDocument(profil, ligne),
        purger: peutPurgerDocument(profil, ligne),
      },
    })),
    total,
    { page, parPage },
  );
}

/** Documents liés à un élément que le compte voit ; seulement ceux qu'il voit aussi. */
export async function documentsLies(
  { type, cibleId }: { type: TypeCible; cibleId: string },
  profil: Profil,
): Promise<{
  documents: (ResumeDocument & { libelleLien: string; droits: { delier: boolean } })[];
}> {
  const cible = await exigerCible(db, profil, type, cibleId);
  const lignes = await db.document.findMany({
    where: {
      AND: [filtreDocumentsVisibles(profil), { liens: { some: { [COLONNE_CIBLE[type]]: cibleId } } }],
    },
    orderBy: ORDRES.MODIFICATION,
    select: { ...CHAMPS_RESUME, ...CHAMPS_DROITS_DOCUMENT },
  });
  return {
    documents: lignes.map((ligne) => ({
      ...resumer(profil, ligne),
      libelleLien: libelleLien(type),
      droits: { delier: peutDelierDocument(profil, ligne, cible.parent) },
    })),
  };
}

/** Comptes actifs à désigner sur un document « Personnes désignées » de cet espace. */
export async function comptesNommables(
  { espace: commission }: { espace: string | null },
  profil: Profil,
): Promise<{ comptes: Personne[] }> {
  exiger(peutDeposerAvecVisibilite(profil, { commission }, "RESTREINT"));
  const comptes = await listerProfils();
  return { comptes: comptes.map(({ id, nom }) => ({ id, nom })) };
}

