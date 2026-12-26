// Faits annoncés après une action des écrans des entreprises sponsors.
import { declarerFaits } from "@/components/admin/faits";
import { accorder } from "@/components/admin/format";

export const FAITS_ENTREPRISES = declarerFaits("sponsors-entreprises", {
  creee: {
    type: "succes",
    titre: "Entreprise créée",
    detail: "Elle est à l’étape « Identifié ». Vous pouvez compléter sa fiche.",
  },
  "etape-changee": (etape: string) => ({
    type: "succes",
    titre: "Étape enregistrée",
    detail: `Nouvelle étape\u00A0: « ${etape} ».`,
  }),
  confirmee: {
    type: "succes",
    titre: "Entreprise confirmée",
    detail:
      "Elle apparaît sur le site public si son logo est enregistré et qu’elle n’a pas été retirée de l’affichage.",
  },
  importe: (entreprises: number, contacts: number) => ({
    type: "succes",
    titre: "Import terminé",
    detail: `${accorder(entreprises, "entreprise créée", "entreprises créées")}, ${accorder(contacts, "contact créé", "contacts créés")}.`,
  }),
});
