import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte } from "@/components/admin/garde";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { enregistrerDepense } from "@/components/admin/finances/depenses/actions";
import {
  DepenseIntrouvable,
  lireDepense,
  lireLignes,
} from "@/components/admin/finances/depenses/lecture";
import {
  avertissementModification,
  lienDepense,
} from "@/components/admin/finances/depenses/logique";
import { SaisieDepense } from "@/components/admin/finances/depenses/SaisieDepense";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";

export const metadata: Metadata = { title: "Modifier une dépense" };

export default async function PageModifierDepense({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigerCompte();
  const { id } = await params;
  const depense = await lireDepense(id);
  if (!depense) return <DepenseIntrouvable />;

  const chemin = lienDepense(depense.id);
  if (!depense.droits.modifier) {
    const motif = depense.annulation
      ? "Cette dépense est annulée\u00A0: elle ne peut plus être modifiée."
      : depense.valideeLe || depense.statut === "PAYEE"
        ? "Cette dépense est approuvée\u00A0: elle ne peut plus être modifiée."
        : "La modification revient à la personne qui a saisi la dépense, à la trésorerie et aux administrateurs.";
    return (
      <EtatVide
        niveau={1}
        titre="Modification impossible"
        actions={<Capsule href={chemin}>Voir la dépense</Capsule>}
      >
        {motif}
      </EtatVide>
    );
  }

  const { groupes } = await lireLignes(depense.ligneId);
  const avertissement = avertissementModification(depense);

  return (
    <>
      <EnTetePage
        titre="Modifier la dépense"
        parent={{ href: chemin, libelle: "La dépense" }}
      />
      <BandeauResultat />
      {avertissement ? (
        <Bandeau type="information" titre="Modifier annule l’approbation">
          {avertissement} Enregistrer sans rien changer ne change rien.
        </Bandeau>
      ) : null}
      <SaisieDepense
        action={enregistrerDepense}
        retour={`${chemin}/modifier`}
        depenseId={depense.id}
        lignes={groupes}
        valeurs={{
          ligneId: depense.ligneId,
          libelle: depense.libelle,
          montantFcfa: String(depense.montantFcfa),
          date: depense.date,
          beneficiaire: depense.beneficiaire ?? "",
        }}
        envoyer="Enregistrer les modifications"
      />
      <p>
        Les justificatifs s’ajoutent et se retirent sur la fiche de la dépense.
      </p>
    </>
  );
}
