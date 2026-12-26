import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte } from "@/components/admin/garde";
import { lireTexte, type ParametresUrl } from "@/components/admin/url";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import {
  confirmerJustificatif,
  creerDepense,
  creerDepenseSansQuitter,
} from "@/components/admin/finances/depenses/actions";
import { lireLignes } from "@/components/admin/finances/depenses/lecture";
import { CHEMIN_DEPENSES } from "@/components/admin/finances/depenses/logique";
import { SaisieDepense } from "@/components/admin/finances/depenses/SaisieDepense";
import { Capsule } from "@/components/ui/Capsule";
import { aujourdhui } from "@/server/projet/dates";

export const metadata: Metadata = { title: "Saisir une dépense" };

export default async function PageNouvelleDepense({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const { ouvertes, groupes } = await lireLignes();

  if (ouvertes.length === 0) {
    return (
      <EtatVide
        niveau={1}
        titre="Page réservée"
        actions={<Capsule href={CHEMIN_DEPENSES}>Voir les dépenses</Capsule>}
      >
        La saisie d’une dépense revient à la trésorerie, aux administrateurs et
        aux responsables de commission.
      </EtatVide>
    );
  }

  // La ligne demandée par l’adresse, ou la première de la commission demandée.
  const demandee = lireTexte(parametres, "ligne");
  const lignes = ouvertes.flatMap((commission) => commission.lignes);
  const commission = ouvertes.find(
    (c) => c.commission === lireTexte(parametres, "commission"),
  );
  const ligneId =
    lignes.find(({ id }) => id === demandee)?.id ??
    commission?.lignes[0]?.id ??
    "";

  return (
    <>
      <EnTetePage
        titre="Saisir une dépense"
        parent={{ href: CHEMIN_DEPENSES, libelle: "Dépenses" }}
      />
      <BandeauResultat />
      {groupes.length === 0 ? (
        <EtatVide
          titre="Aucune ligne de budget"
          actions={<Capsule href="/admin/finances">Voir le budget</Capsule>}
        >
          Une dépense se rattache à une ligne de budget. Demandez à la
          trésorerie ou à un administrateur d’en créer une.
        </EtatVide>
      ) : (
        <SaisieDepense
          action={creerDepense}
          creer={creerDepenseSansQuitter}
          confirmer={confirmerJustificatif}
          retour={`${CHEMIN_DEPENSES}/nouvelle`}
          lignes={groupes}
          valeurs={{
            ligneId,
            libelle: "",
            montantFcfa: "",
            date: aujourdhui(),
            beneficiaire: "",
          }}
          envoyer="Enregistrer la dépense"
        />
      )}
    </>
  );
}
