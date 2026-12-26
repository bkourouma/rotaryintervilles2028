// Reprise d'une demande du formulaire public (`PartnerRequest`) en entreprise et contact.
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import type { FormatInteret } from "@/server/validation/constantes";

import { cleEntreprise } from "../constantes";
import { peutGererSponsors, peutVoirSponsors, type ProfilSponsoring } from "../droits";
import type { ConversionSaisie } from "../validation/entreprises";
import { exigerEntreprise, exigerPorteur, MESSAGES_ENTREPRISE } from "./commun";

export interface BilanConversion {
  entrepriseId: string;
  contactId: string;
  /** `false` : demande rattachée à une entreprise existante. */
  entrepriseCreee: boolean;
}

export function convertirDemande(
  { demandeId, entrepriseId, porteurId }: ConversionSaisie,
  profil: ProfilSponsoring,
): Promise<BilanConversion> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const demande = await tx.partnerRequest.findUnique({
      where: { id: demandeId },
      include: { conversion: { select: { demandeId: true } } },
    });
    if (!demande) throw new ErreurMetier(MESSAGES_ENTREPRISE.DEMANDE_INTROUVABLE, "demandeId");
    if (demande.conversion) {
      throw new ErreurMetier(MESSAGES_ENTREPRISE.DEMANDE_DEJA_CONVERTIE, "demandeId");
    }

    let cible = entrepriseId;
    if (cible) {
      await exigerEntreprise(tx, cible);
    } else {
      const raisonSociale = demande.organisation.trim();
      const cle = cleEntreprise(raisonSociale);
      if (!cle) throw new ErreurMetier(MESSAGES_ENTREPRISE.NOM_INEXPLOITABLE, "entrepriseId");
      if (await tx.entreprise.findUnique({ where: { cle }, select: { id: true } })) {
        throw new ErreurMetier(MESSAGES_ENTREPRISE.DOUBLON_CONVERSION, "entrepriseId");
      }
      if (porteurId) await exigerPorteur(tx, porteurId);
      cible = (
        await tx.entreprise.create({
          data: {
            raisonSociale,
            cle,
            origine: "DEMANDE_RECUE",
            porteurId,
            creeParId: profil.id,
            changements: { create: { auteurId: profil.id, apres: "IDENTIFIE" } },
          },
          select: { id: true },
        })
      ).id;
    }

    const contacts = await tx.contactSponsor.findMany({
      where: { entrepriseId: cible },
      select: { id: true, email: true, principal: true },
    });
    const email = demande.email.trim().toLowerCase();
    let contactId = contacts.find((c) => c.email?.toLowerCase() === email)?.id;
    contactId ??= (
      await tx.contactSponsor.create({
        data: {
          entrepriseId: cible,
          // Le formulaire public ne sépare pas nom et prénoms.
          nom: demande.nomContact,
          fonction: demande.fonction,
          email,
          telephone: demande.telephone,
          principal: !contacts.some((c) => c.principal),
        },
        select: { id: true },
      })
    ).id;

    await tx.conversionDemande.create({
      data: { demandeId, entrepriseId: cible, contactId, auteurId: profil.id },
    });
    await journaliser(
      { acteur: profil.id, action: "DEMANDE_CONVERTIE", cible, details: demandeId },
      tx,
    );
    return { entrepriseId: cible, contactId, entrepriseCreee: !entrepriseId };
  });
}

export interface DemandeNonConvertie {
  id: string;
  organisation: string;
  nomContact: string;
  fonction: string | null;
  email: string;
  telephone: string;
  formatInteret: FormatInteret;
  message: string;
  createdAt: Date;
  /** Entreprise du même nom : la conversion exigera de la désigner. */
  entrepriseExistante: { id: string; raisonSociale: string } | null;
}

/** Des plus récentes aux plus anciennes. */
export async function listerDemandesNonConverties(
  pagination: { page: number; parPage: number },
  profil: ProfilSponsoring,
): Promise<Page<DemandeNonConvertie>> {
  exiger(peutVoirSponsors(profil));
  const where = { conversion: { is: null } };
  const [total, demandes] = await Promise.all([
    db.partnerRequest.count({ where }),
    db.partnerRequest.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...decalage(pagination),
    }),
  ]);
  const existantes = await db.entreprise.findMany({
    where: { cle: { in: demandes.map((d) => cleEntreprise(d.organisation)) } },
    select: { id: true, raisonSociale: true, cle: true },
  });
  const parCle = new Map(
    existantes.map(({ cle, id, raisonSociale }) => [cle, { id, raisonSociale }]),
  );
  return paginer(
    demandes.map((d) => ({
      ...d,
      entrepriseExistante: parCle.get(cleEntreprise(d.organisation)) ?? null,
    })),
    total,
    pagination,
  );
}
