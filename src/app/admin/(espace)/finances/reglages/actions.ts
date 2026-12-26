"use server";

import { conclureLot } from "@/components/admin/documents/partage/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { accorderTresorerie, retirerTresorerie } from "@/server/projet/actions/appartenances";
import { reglerSeuilApprobation } from "@/server/projet/actions/budget";

export async function enregistrerSeuil(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await reglerSeuilApprobation({
    seuilFcfa: formulaire.get("seuilFcfa"),
  });
  return conclureLot(
    resultat,
    formulaire,
    ({ seuilFcfa }) => ({
      type: "succes",
      titre: "Seuil enregistré",
      detail:
        seuilFcfa === null
          ? "Aucun seuil\u00A0: une seule approbation suffit."
          : "La règle s’applique aux prochaines approbations.",
    }),
    { conserver: ["seuilFcfa"] },
  );
}

export async function accorder(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await accorderTresorerie(formulaire.get("compteId"));
  return conclureLot(resultat, formulaire, {
    type: "succes",
    titre: "Trésorerie accordée",
    detail: "Ce compte peut maintenant saisir, approuver et payer des dépenses.",
  });
}

export async function retirer(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retirerTresorerie(formulaire.get("compteId"));
  return conclureLot(resultat, formulaire, {
    type: "succes",
    titre: "Trésorerie retirée",
    detail: "Les approbations déjà données restent comptées.",
  });
}
