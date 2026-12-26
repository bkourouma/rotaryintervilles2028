import type { Prisma } from "@/generated/prisma/client";
import { journalDe } from "@/server/admin/journal";
import { type Page, paginer } from "@/server/admin/pagination";
import { contient, personneCorrespond } from "@/server/admin/recherche";
import type { FiltresDossiers } from "@/server/admin/schemas";
import { db } from "@/server/db";

type Filtres = Omit<FiltresDossiers, "page" | "parPage">;

/** Identifiants des dossiers retenus, du plus récent au plus ancien. */
export async function idsDossiers(filtres: Filtres): Promise<string[]> {
  const { statut, formule, typeDossier, club, recherche } = filtres;
  const lignes = await db.dossierInscription.findMany({
    where: {
      statut,
      type: typeDossier,
      participants: formule ? { some: { formule } } : undefined,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      reference: true,
      payeurNom: true,
      payeurPrenoms: true,
      payeurEmail: true,
      payeurTelephone: true,
      participants: {
        select: {
          nom: true,
          prenoms: true,
          email: true,
          telephone: true,
          club: true,
          formule: true,
        },
      },
    },
  });

  return lignes
    .filter(
      (d) =>
        // La formule et le club doivent concerner le même participant.
        !club ||
        d.participants.some(
          (p) => (!formule || p.formule === formule) && contient(p.club, club),
        ),
    )
    .filter(
      (d) =>
        !recherche ||
        contient(d.reference, recherche) ||
        personneCorrespond(
          {
            nom: d.payeurNom,
            prenoms: d.payeurPrenoms,
            email: d.payeurEmail,
            telephone: d.payeurTelephone,
          },
          recherche,
        ) ||
        d.participants.some((p) => personneCorrespond(p, recherche)),
    )
    .map((d) => d.id);
}

const selectionResume = {
  id: true,
  reference: true,
  type: true,
  statut: true,
  payeurNom: true,
  payeurPrenoms: true,
  payeurEmail: true,
  payeurTelephone: true,
  montantTotalFcfa: true,
  createdAt: true,
  payeLe: true,
  annuleLe: true,
  participants: { select: { club: true } },
} satisfies Prisma.DossierInscriptionSelect;

type LigneResume = Prisma.DossierInscriptionGetPayload<{ select: typeof selectionResume }>;

export type DossierResume = Omit<LigneResume, "participants"> & {
  nombreParticipants: number;
  clubs: string[];
};

export async function listerDossiers(filtres: FiltresDossiers): Promise<Page<DossierResume>> {
  const ids = await idsDossiers(filtres);
  const debut = (filtres.page - 1) * filtres.parPage;
  const lignes = await db.dossierInscription.findMany({
    where: { id: { in: ids.slice(debut, debut + filtres.parPage) } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: selectionResume,
  });
  const elements = lignes.map(({ participants, ...dossier }) => ({
    ...dossier,
    nombreParticipants: participants.length,
    clubs: [...new Set(participants.map((p) => p.club))],
  }));
  return paginer(elements, ids.length, filtres);
}

export async function detailDossier(reference: string) {
  const dossier = await db.dossierInscription.findUnique({
    where: { reference },
    include: {
      participants: { orderBy: [{ nom: "asc" }, { prenoms: "asc" }] },
      paiements: {
        orderBy: { createdAt: "asc" },
        omit: { urlPaiement: true, empreinteJeton: true },
      },
    },
  });
  if (!dossier) return null;
  const journal = await journalDe([
    dossier.reference,
    dossier.id,
    ...dossier.paiements.flatMap((p) => [p.id, p.transactionId]),
  ]);
  return { dossier, journal };
}

export type DetailDossier = NonNullable<Awaited<ReturnType<typeof detailDossier>>>;
