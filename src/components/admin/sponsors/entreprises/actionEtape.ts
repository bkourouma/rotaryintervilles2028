"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et l’habilitation.
import {
  ETAPES_SPONSOR,
  LIBELLES_ETAPE_SPONSOR,
  motifObligatoire,
} from "@/server/sponsors/constantes";
import { changerEtapeEntreprise } from "@/server/sponsors/actions/entreprises";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_ENTREPRISES } from "./faits";

export async function soumettreEtape(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const etape = ETAPES_SPONSOR.find((valeur) => valeur === formulaire.get("etape"));
  const resultat = await changerEtapeEntreprise({
    entrepriseId: formulaire.get("entrepriseId"),
    etape,
    // Le champ est masqué pour les autres étapes : sa saisie ne doit pas y être enregistrée.
    motif: etape && motifObligatoire(etape) ? (formulaire.get("motif") ?? undefined) : undefined,
  });
  return conclure(
    resultat,
    formulaire,
    () =>
      etape === "CONFIRME" || !etape
        ? FAITS_ENTREPRISES.confirmee
        : FAITS_ENTREPRISES["etape-changee"](LIBELLES_ETAPE_SPONSOR[etape]),
    // `colonne` et `page` sont à valeurs fermées.
    { conserver: ["etape", "motif"], parametres: ["colonne", "page"] },
  );
}
