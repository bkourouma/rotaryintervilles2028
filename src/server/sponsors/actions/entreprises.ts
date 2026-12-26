"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par une
// enveloppe de `../action`.
import type { Page } from "@/server/admin/pagination";
import { identifiantSchema } from "@/server/projet/validation/commun";

import {
  avecProfilSponsoring,
  ecritureSponsoring,
  lectureSponsoring,
  type Resultat,
} from "../action";
import * as contacts from "../entreprises/contacts";
import * as conversion from "../entreprises/conversion";
import * as entreprises from "../entreprises/entreprises";
import * as lectures from "../entreprises/lectures";
import * as schemas from "../validation/entreprises";

export async function creerEntreprise(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(
    schemas.creationEntrepriseSchema,
    entree,
    entreprises.creerEntreprise,
  );
}

export async function modifierEntreprise(entree: unknown): Promise<Resultat> {
  return ecritureSponsoring(
    schemas.modificationEntrepriseSchema,
    entree,
    entreprises.modifierEntreprise,
  );
}

export async function changerEtapeEntreprise(entree: unknown): Promise<Resultat> {
  return ecritureSponsoring(schemas.changementEtapeSchema, entree, entreprises.changerEtape);
}

export async function ajouterContactSponsor(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.ajoutContactSchema, entree, contacts.ajouterContact);
}

export async function modifierContactSponsor(entree: unknown): Promise<Resultat> {
  return ecritureSponsoring(
    schemas.modificationContactSchema,
    entree,
    contacts.modifierContact,
  );
}

export async function supprimerContactSponsor(contactId: unknown): Promise<Resultat> {
  return ecritureSponsoring(
    identifiantSchema,
    contactId,
    contacts.supprimerContact,
    "contactId",
  );
}

export async function convertirDemandePartenariat(
  entree: unknown,
): Promise<Resultat<conversion.BilanConversion>> {
  return ecritureSponsoring(
    schemas.conversionDemandeSchema,
    entree,
    conversion.convertirDemande,
  );
}

export async function listerDemandesNonConverties(
  pagination?: unknown,
): Promise<Resultat<Page<conversion.DemandeNonConvertie>>> {
  return lectureSponsoring(
    schemas.paginationDemandesSchema,
    pagination ?? {},
    conversion.listerDemandesNonConverties,
  );
}

export async function listerEntreprises(
  filtres?: unknown,
): Promise<Resultat<Page<lectures.ResumeEntreprise>>> {
  return lectureSponsoring(
    schemas.filtresEntreprisesSchema,
    filtres ?? {},
    lectures.listerEntreprises,
  );
}

export async function lireEntreprise(
  entrepriseId: unknown,
): Promise<Resultat<{ entreprise: lectures.FicheEntreprise }>> {
  return lectureSponsoring(
    identifiantSchema,
    entrepriseId,
    lectures.lireEntreprise,
    "entrepriseId",
  );
}

export async function listerPorteursSponsoring(): Promise<
  Resultat<{ porteurs: { id: string; nom: string }[] }>
> {
  return avecProfilSponsoring(lectures.listerPorteurs);
}
