import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import {
  droitsModeles,
  SAISIE_VIDE,
  saisieDeCopie,
} from "@/components/admin/communication/modeles/affichage";
import { CHEMINS_MODELES } from "@/components/admin/communication/modeles/chemins";
import { FormulaireModele } from "@/components/admin/communication/modeles/FormulaireModele";
import styles from "@/components/admin/communication/modeles/Modeles.module.css";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Introuvable, PageReservee } from "@/components/admin/projet/socle/Etats";
import { lireTexte, type ParametresUrl } from "@/components/admin/url";
import { lireModele } from "@/server/communication/actions/modeles";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Nouveau modèle" };

const RETOUR = { href: CHEMINS_MODELES.liste, libelle: "Modèles" };

export default async function PageNouveauModele({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const profil = await profilConnecte();
  if (!profil || !droitsModeles(profil).gerer) {
    return (
      <PageReservee
        texte="Créer un modèle demande l’habilitation « communication », donnée par un administrateur."
        retour={{ href: CHEMINS_MODELES.liste, libelle: "Voir les modèles" }}
      />
    );
  }
  const copie = lireTexte(await searchParams, "copie");
  let initiale = SAISIE_VIDE;
  if (copie) {
    const lu = await lireModele(copie);
    if (!lu.ok) {
      if (!lu.erreurs.id) exigerResultat(lu);
      return (
        <Introuvable
          titre="Modèle introuvable"
          retour={{ href: CHEMINS_MODELES.liste, libelle: "Tous les modèles" }}
        />
      );
    }
    initiale = saisieDeCopie(lu.modele);
  }

  return (
    <Colonne largeur={44}>
      <EnTetePage
        titre={copie ? "Dupliquer un modèle" : "Nouveau modèle"}
        parent={RETOUR}
        description={copie ? "Rien n’est enregistré avant « Créer le modèle »." : undefined}
      />
      <BandeauResultat />
      <div className={styles.page}>
        <FormulaireModele
          key={copie}
          initiale={initiale}
          retour={copie ? CHEMINS_MODELES.copie(copie) : CHEMINS_MODELES.nouveau}
        />
      </div>
    </Colonne>
  );
}
