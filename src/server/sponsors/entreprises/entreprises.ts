// Création et modification des entreprises, étapes du démarchage.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";

import { cleEntreprise, motifObligatoire } from "../constantes";
import { peutGererSponsors, type ProfilSponsoring } from "../droits";
import type {
  ChangementEtapeSaisi,
  CreationEntreprise,
  ModificationEntreprise,
} from "../validation/entreprises";
import { exigerEntreprise, exigerPorteur, MESSAGES_ENTREPRISE } from "./commun";

export function creerEntreprise(
  donnees: CreationEntreprise,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const cle = cleEntreprise(donnees.raisonSociale);
    if (await tx.entreprise.findUnique({ where: { cle }, select: { id: true } })) {
      throw new ErreurMetier(MESSAGES_ENTREPRISE.DOUBLON, "raisonSociale");
    }
    if (donnees.porteurId) await exigerPorteur(tx, donnees.porteurId);
    const { id } = await tx.entreprise.create({
      data: {
        ...donnees,
        cle,
        creeParId: profil.id,
        changements: { create: { auteurId: profil.id, apres: "IDENTIFIE" } },
      },
      select: { id: true },
    });
    await journaliser({ acteur: profil.id, action: "ENTREPRISE_CREEE", cible: id }, tx);
    return { id };
  });
}

export function modifierEntreprise(
  { entrepriseId, ...champs }: ModificationEntreprise,
  profil: ProfilSponsoring,
): Promise<object> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const avant = await exigerEntreprise(tx, entrepriseId);
    const modifies = (Object.keys(champs) as (keyof typeof champs)[]).filter(
      (champ) => champs[champ] !== undefined && champs[champ] !== avant[champ],
    );
    if (modifies.length === 0) return {};

    let cle: string | undefined;
    if (champs.raisonSociale !== undefined) {
      cle = cleEntreprise(champs.raisonSociale);
      const autre = await tx.entreprise.findUnique({ where: { cle }, select: { id: true } });
      if (autre && autre.id !== entrepriseId) {
        throw new ErreurMetier(MESSAGES_ENTREPRISE.DOUBLON, "raisonSociale");
      }
    }
    // Un porteur inchangé n'est pas recontrôlé : la fiche reste modifiable s'il a perdu l'accès.
    if (champs.porteurId && champs.porteurId !== avant.porteurId) {
      await exigerPorteur(tx, champs.porteurId);
    }
    await tx.entreprise.update({ where: { id: entrepriseId }, data: { ...champs, cle } });
    await journaliser(
      {
        acteur: profil.id,
        action: "ENTREPRISE_MODIFIEE",
        cible: entrepriseId,
        // Les noms des champs seulement, jamais leurs valeurs.
        details: modifies.join(", "),
      },
      tx,
    );
    return {};
  });
}

/** Toute transition est admise ; la même étape ne change rien. */
export function changerEtape(
  { entrepriseId, etape, motif }: ChangementEtapeSaisi,
  profil: ProfilSponsoring,
): Promise<object> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const avant = await exigerEntreprise(tx, entrepriseId);
    if (avant.etape === etape) return {};
    if (motifObligatoire(etape) && !motif) throw new ErreurMetier("Indiquez le motif.", "motif");
    const maintenant = new Date();
    await tx.entreprise.update({
      where: { id: entrepriseId },
      data: { etape, etapeLe: maintenant },
    });
    await tx.changementEtape.create({
      data: {
        entrepriseId,
        auteurId: profil.id,
        avant: avant.etape,
        apres: etape,
        motif: motif ?? null,
        createdAt: maintenant,
      },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "ENTREPRISE_ETAPE",
        cible: entrepriseId,
        details: `${avant.etape} → ${etape}`,
      },
      tx,
    );
    return {};
  });
}
