import type { Metadata } from "next";

import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import styles from "@/components/admin/profils/annuaire/Annuaire.module.css";
import { FicheMembre } from "@/components/admin/profils/annuaire/FicheMembre";
import { LienProfil } from "@/components/admin/profils/annuaire/LienProfil";
import { CHEMINS_PROFILS } from "@/components/admin/profils/commun/chemins";
import { nomAffiche } from "@/components/admin/profils/edition/affichage";
import { Capsule } from "@/components/ui/Capsule";
import { lireAnnuaire } from "@/server/profils/actions/profils";
import { peutListerIncomplets, peutVoirAnnuaire } from "@/server/profils/droits";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Fiche d’un membre" };

export default async function PageFicheMembre({
  params,
}: {
  params: Promise<{ compteId: string }>;
}) {
  await exigerCompte();
  const moi = await profilConnecte();
  if (!moi || !peutVoirAnnuaire(moi)) {
    return (
      <EtatVide niveau={1} titre="Page réservée">
        Votre compte ne donne pas accès à l’annuaire.
      </EtatVide>
    );
  }
  const { compteId } = await params;
  // L’annuaire, ouvert à tout compte actif ; `lireProfilMembre` est réservé au titulaire et à
  // l’administrateur. Il ne liste que les comptes actifs.
  const fiche = exigerResultat(await lireAnnuaire()).profils.find((f) => f.compteId === compteId);
  if (!fiche) {
    return (
      <EtatVide
        niveau={1}
        titre="Membre introuvable"
        actions={<Capsule href={CHEMINS_PROFILS.annuaire}>Voir l’annuaire</Capsule>}
      >
        Ce compte n’existe pas ou n’est plus actif.
      </EtatVide>
    );
  }

  return (
    <Colonne largeur={56}>
      <EnTetePage
        titre={nomAffiche(fiche)}
        parent={{ href: CHEMINS_PROFILS.annuaire, libelle: "Annuaire" }}
      >
        <div className={styles.commandes}>
          {fiche.compteId === moi.id ? (
            <LienProfil href={CHEMINS_PROFILS.monProfil} libelle="Mon profil" />
          ) : null}
          {peutListerIncomplets(moi) ? (
            <LienProfil
              href={CHEMINS_PROFILS.corriger(fiche.compteId)}
              libelle="Corriger ce profil"
            />
          ) : null}
        </div>
      </EnTetePage>
      <FicheMembre fiche={fiche} />
    </Colonne>
  );
}
