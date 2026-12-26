import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte } from "@/components/admin/garde";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import { saisir } from "@/components/admin/finances/recettes/actions";
import { Formulaire } from "@/components/admin/finances/recettes/Formulaire";
import {
  CHEMIN_NOUVELLE,
  CHEMIN_RECETTES,
} from "@/components/admin/finances/recettes/logique";
import { saisiesRecette } from "@/components/admin/finances/recettes/saisies";
import { lireTexte, type ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { peutSaisirRecette } from "@/server/budget/droits";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Saisir une recette" };

export default async function PageNouvelleRecette({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const profil = await profilConnecte();
  const retourListe = (
    <Capsule href={CHEMIN_RECETTES}>Voir les recettes</Capsule>
  );
  if (!profil || !peutSaisirRecette(profil)) {
    return (
      <EtatVide niveau={1} titre="Page réservée" actions={retourListe}>
        La saisie des recettes revient à la trésorerie et aux administrateurs.
      </EtatVide>
    );
  }
  // Un identifiant seulement : libellé et montant proposés sont relus au serveur.
  const depense = lireTexte(await searchParams, "depense", 64);
  const { saisies, categories } = await saisiesRecette({ depense });

  return (
    <>
      <EnTetePage
        titre="Saisir une recette"
        parent={{ href: CHEMIN_RECETTES, libelle: "Recettes" }}
      />
      <BandeauResultat />
      <div className={budget.page}>
        {categories === 0 ? (
          <EtatVide titre="Aucune catégorie en service" actions={retourListe}>
            Un administrateur doit d’abord activer une catégorie de recettes
            dans les réglages des finances.
          </EtatVide>
        ) : (
          <div className={budget.section}>
            <Texte>
              La recette ne comptera qu’après sa validation par un autre compte
              habilité. Les inscriptions, les cotisations et le sponsoring sont
              déjà comptés{"\u00A0"}: ne les saisissez pas ici.
            </Texte>
            <Formulaire
              action={saisir}
              retour={CHEMIN_NOUVELLE}
              saisies={saisies}
              envoyer="Enregistrer la recette"
            />
          </div>
        )}
      </div>
    </>
  );
}
