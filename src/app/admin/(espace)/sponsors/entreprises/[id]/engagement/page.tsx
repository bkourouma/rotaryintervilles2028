import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { apostrophes } from "@/components/admin/format";
import { exigerResultat } from "@/components/admin/garde";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import { enregistrerEngagement } from "@/components/admin/sponsors/fiche/actions";
import { FormulaireFiche } from "@/components/admin/sponsors/fiche/FormulaireFiche";
import { lireFiche } from "@/components/admin/sponsors/fiche/lecture";
import { versementsOuverts } from "@/components/admin/sponsors/fiche/logique";
import { lireEngagementSponsor } from "@/server/sponsors/actions/engagements";
import { LIBELLES_NATURE_ENGAGEMENT, NATURES_ENGAGEMENT } from "@/server/sponsors/constantes";
import { FORMATS_INTERET, LIBELLES_FORMAT_INTERET } from "@/server/validation/constantes";

export const metadata: Metadata = { title: "Engagement d’une entreprise" };

const enTexte = (montant: number | null | undefined) => (montant ? String(montant) : "");

export default async function PageEngagement({ params }: { params: Promise<{ id: string }> }) {
  const { habilite } = await exigerAccesSponsoring();
  if (!habilite) return <ReserveSponsoring />;

  const entreprise = await lireFiche((await params).id);
  const { engagement, versements } = exigerResultat(await lireEngagementSponsor(entreprise.id));
  const chemin = lienEntreprise(entreprise.id);
  const verrouille = versementsOuverts(versements) > 0;

  return (
    <>
      <EnTetePage
        titre={engagement ? "Modifier l’engagement" : "Définir l’engagement"}
        description={entreprise.raisonSociale}
        parent={{ href: chemin, libelle: "Retour à la fiche" }}
      />
      <FormulaireFiche
        action={enregistrerEngagement}
        retour={`${chemin}/engagement`}
        champs={{ entrepriseId: entreprise.id }}
        envoyer="Enregistrer l’engagement"
        saisies={[
          {
            genre: "liste",
            nom: "format",
            label: "Format de partenariat",
            required: true,
            initiale: engagement?.format,
            options: FORMATS_INTERET.map((valeur) => ({
              valeur,
              libelle: apostrophes(LIBELLES_FORMAT_INTERET[valeur]),
            })),
          },
          {
            nom: "libelleAutre",
            label: "Précisez le format",
            aide: "Pour le format « Autre ». Le site public n’affiche pas ce texte.",
            maxLength: 150,
            pour: "autre",
            initiale: engagement?.libelleAutre ?? "",
          },
          {
            genre: "choix",
            nom: "nature",
            label: "Nature",
            aide: verrouille
              ? "Des versements sont enregistrés : l’engagement doit rester en numéraire."
              : undefined,
            required: true,
            initiale: engagement?.nature ?? "NUMERAIRE",
            options: NATURES_ENGAGEMENT.map((valeur) => ({
              valeur,
              libelle: LIBELLES_NATURE_ENGAGEMENT[valeur],
              disabled: verrouille && valeur === "EN_NATURE",
            })),
          },
          {
            genre: "montant",
            nom: "montantPromisFcfa",
            label: "Montant promis en FCFA",
            aide: "Pour un engagement en numéraire. Nombre entier, sans décimale.",
            pour: "numeraire",
            initiale: enTexte(engagement?.montantPromisFcfa),
          },
          {
            genre: "zone",
            nom: "description",
            label: "Description de l’apport",
            aide: "Pour un apport en nature : ce que l’entreprise fournit, en quelle quantité.",
            maxLength: 5000,
            pour: "en-nature",
            initiale: engagement?.description ?? "",
          },
          {
            genre: "montant",
            nom: "valeurEstimeeFcfa",
            label: "Valeur estimée en FCFA",
            aide: "Pour un apport en nature. Elle est comptée à part, jamais avec l’argent reçu.",
            pour: "en-nature",
            initiale: enTexte(engagement?.valeurEstimeeFcfa),
          },
        ]}
      >
        {engagement ? (
          <p>L’engagement actuel est remplacé en entier par ce que vous enregistrez ici.</p>
        ) : null}
      </FormulaireFiche>
    </>
  );
}
