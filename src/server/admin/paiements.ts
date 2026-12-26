import { decalage, type Page, paginer } from "@/server/admin/pagination";
import { db } from "@/server/db";

export interface PaiementAVerifier {
  id: string;
  prestataire: string;
  moyen: string | null;
  /** Montant demandé au payeur pour ce paiement. */
  montantFcfa: number;
  /** Montant annoncé par le prestataire ; `null` s'il est inconnu. */
  montantRecuFcfa: number | null;
  /** Réservé au comité. */
  motifVerification: string | null;
  referenceDeclaree: string | null;
  referencePrestataire: string | null;
  createdAt: Date;
  cible: {
    genre: "DOSSIER" | "CLUB";
    reference: string;
    libelle: string;
    statut: string;
    montantAttenduFcfa: number;
  } | null;
}

/** Du plus ancien au plus récent : le premier arrivé est vérifié en premier. */
export async function listerPaiementsAVerifier(pagination: {
  page: number;
  parPage: number;
}): Promise<Page<PaiementAVerifier>> {
  const where = { statut: "A_VERIFIER" } as const;
  const [total, lignes] = await Promise.all([
    db.paiement.count({ where }),
    db.paiement.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: { dossier: true, inscriptionClub: true },
      ...decalage(pagination),
    }),
  ]);
  const elements = lignes.map((p): PaiementAVerifier => {
    const { dossier, inscriptionClub: club } = p;
    return {
      id: p.id,
      prestataire: p.prestataire,
      moyen: p.moyen,
      montantFcfa: p.montantFcfa,
      montantRecuFcfa: p.montantRecuFcfa,
      motifVerification: p.motifVerification,
      referenceDeclaree: p.referenceDeclaree,
      referencePrestataire: p.referencePrestataire,
      createdAt: p.createdAt,
      cible: dossier
        ? {
            genre: "DOSSIER",
            reference: dossier.reference,
            libelle: `${dossier.payeurNom} ${dossier.payeurPrenoms}`,
            statut: dossier.statut,
            montantAttenduFcfa: dossier.montantTotalFcfa,
          }
        : club
          ? {
              genre: "CLUB",
              reference: club.reference,
              libelle: club.nomClub,
              statut: club.statut,
              montantAttenduFcfa: club.montantFcfa,
            }
          : null,
    };
  });
  return paginer(elements, total, pagination);
}
