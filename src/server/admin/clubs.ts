import { journalDe } from "@/server/admin/journal";
import { type Page, paginer } from "@/server/admin/pagination";
import { contient, personneCorrespond } from "@/server/admin/recherche";
import type { FiltresClubs } from "@/server/admin/schemas";
import { db } from "@/server/db";

/** Inscriptions de club retenues, de la plus récente à la plus ancienne. */
export async function clubsFiltres(filtres: Omit<FiltresClubs, "page" | "parPage">) {
  const { statut, club, recherche } = filtres;
  const lignes = await db.inscriptionClub.findMany({
    where: { statut },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return lignes.filter(
    (c) =>
      (!club || contient(c.nomClub, club)) &&
      (!recherche ||
        [c.reference, c.nomClub, c.ville].some((v) => contient(v, recherche)) ||
        personneCorrespond(
          {
            nom: c.contactNom,
            prenoms: c.contactPrenoms,
            email: c.contactEmail,
            telephone: c.contactTelephone,
          },
          recherche,
        )),
  );
}

export type ClubResume = Awaited<ReturnType<typeof clubsFiltres>>[number];

export async function listerClubs(filtres: FiltresClubs): Promise<Page<ClubResume>> {
  const lignes = await clubsFiltres(filtres);
  const debut = (filtres.page - 1) * filtres.parPage;
  return paginer(lignes.slice(debut, debut + filtres.parPage), lignes.length, filtres);
}

export async function detailClub(reference: string) {
  const inscription = await db.inscriptionClub.findUnique({
    where: { reference },
    include: {
      paiements: {
        orderBy: { createdAt: "asc" },
        omit: { urlPaiement: true, empreinteJeton: true },
      },
    },
  });
  if (!inscription) return null;
  const journal = await journalDe([
    inscription.reference,
    inscription.id,
    ...inscription.paiements.flatMap((p) => [p.id, p.transactionId]),
  ]);
  return { inscription, journal };
}

export type DetailClub = NonNullable<Awaited<ReturnType<typeof detailClub>>>;
