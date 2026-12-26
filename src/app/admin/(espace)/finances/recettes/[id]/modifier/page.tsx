import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte } from "@/components/admin/garde";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import { modifier } from "@/components/admin/finances/recettes/actions";
import { Formulaire } from "@/components/admin/finances/recettes/Formulaire";
import { lireRecette } from "@/components/admin/finances/recettes/lecture";
import {
  CHEMIN_RECETTES,
  lienModifier,
} from "@/components/admin/finances/recettes/logique";
import { saisiesRecette } from "@/components/admin/finances/recettes/saisies";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";

export const metadata: Metadata = { title: "Modifier une recette" };

export default async function PageModifierRecette({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigerCompte();
  const { id } = await params;
  const recette = await lireRecette(id);
  if (!recette?.droits.modifier) {
    return (
      <EtatVide
        niveau={1}
        titre="Modification impossible"
        actions={<Capsule href={CHEMIN_RECETTES}>Voir les recettes</Capsule>}
      >
        Cette recette n’existe plus, elle est validée ou annulée, ou votre compte
        ne peut pas la modifier.
      </EtatVide>
    );
  }
  const { saisies } = await saisiesRecette({ recette });

  return (
    <>
      <EnTetePage
        titre="Modifier la recette"
        parent={{ href: CHEMIN_RECETTES, libelle: "Recettes" }}
      />
      <BandeauResultat />
      <div className={budget.page}>
        <div className={budget.section}>
          <Texte>
            Si vous modifiez cette recette, vous ne pourrez plus la valider{"\u00A0"}:
            un autre compte habilité devra le faire.
          </Texte>
          <Formulaire
            action={modifier}
            retour={lienModifier(recette.id)}
            champs={{ recetteId: recette.id }}
            saisies={saisies}
            envoyer="Enregistrer les modifications"
          />
        </div>
      </div>
    </>
  );
}
