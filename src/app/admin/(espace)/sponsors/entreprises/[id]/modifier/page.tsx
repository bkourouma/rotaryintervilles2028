import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerResultat } from "@/components/admin/garde";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import { enregistrerIdentite } from "@/components/admin/sponsors/fiche/actions";
import { FormulaireFiche } from "@/components/admin/sponsors/fiche/FormulaireFiche";
import { lireFiche } from "@/components/admin/sponsors/fiche/lecture";
import { estVisible, optionsPorteur } from "@/components/admin/sponsors/fiche/logique";
import { listerPorteursSponsoring } from "@/server/sponsors/actions/entreprises";
import { LIBELLES_ORIGINE_ENTREPRISE, ORIGINES_ENTREPRISE } from "@/server/sponsors/constantes";

export const metadata: Metadata = { title: "Modifier une entreprise" };

export default async function PageModifierEntreprise({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { habilite } = await exigerAccesSponsoring();
  if (!habilite) return <ReserveSponsoring />;

  const entreprise = await lireFiche((await params).id);
  const { porteurs } = exigerResultat(await listerPorteursSponsoring());
  const chemin = lienEntreprise(entreprise.id);

  return (
    <>
      <EnTetePage
        titre="Modifier la fiche"
        description={entreprise.raisonSociale}
        parent={{ href: chemin, libelle: "Retour à la fiche" }}
      />
      <FormulaireFiche
        action={enregistrerIdentite}
        retour={`${chemin}/modifier`}
        champs={{ entrepriseId: entreprise.id }}
        envoyer="Enregistrer"
        saisies={[
          {
            nom: "raisonSociale",
            label: "Raison sociale",
            required: true,
            minLength: 2,
            maxLength: 150,
            initiale: entreprise.raisonSociale,
          },
          {
            nom: "nomPublic",
            label: "Nom public",
            aide: "Celui affiché sur le site, s’il diffère de la raison sociale.",
            maxLength: 150,
            initiale: entreprise.nomPublic ?? "",
          },
          {
            nom: "secteur",
            label: "Secteur",
            maxLength: 80,
            initiale: entreprise.secteur ?? "",
          },
          {
            genre: "adresse-web",
            nom: "siteWeb",
            label: "Site web",
            aide: "Adresse complète, commençant par https://",
            maxLength: 300,
            initiale: entreprise.siteWeb ?? "",
          },
          {
            nom: "adresse",
            label: "Adresse",
            maxLength: 300,
            initiale: entreprise.adresse ?? "",
          },
          {
            genre: "liste",
            nom: "origine",
            label: "Origine",
            invite: null,
            initiale: entreprise.origine,
            options: ORIGINES_ENTREPRISE.map((valeur) => ({
              valeur,
              libelle: LIBELLES_ORIGINE_ENTREPRISE[valeur],
            })),
          },
          {
            genre: "liste",
            nom: "porteurId",
            label: "Porteur du dossier",
            aide: "La personne qui suit l’entreprise et reçoit ses rappels de relance.",
            invite: "Aucun pour le moment",
            initiale: entreprise.porteur?.id ?? "",
            options: optionsPorteur(porteurs, entreprise.porteur),
          },
          {
            genre: "zone",
            nom: "notes",
            label: "Notes du comité",
            aide: "Jamais montrées au public.",
            maxLength: 5000,
            initiale: entreprise.notes ?? "",
          },
        ]}
      >
        {estVisible(entreprise) ? (
          <p>
            Cette entreprise est visible sur le site public{"\u00A0"}: un changement de nom ou de
            site web y apparaîtra aussitôt.
          </p>
        ) : null}
      </FormulaireFiche>
    </>
  );
}
