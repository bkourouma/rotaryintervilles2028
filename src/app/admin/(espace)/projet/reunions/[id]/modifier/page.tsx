import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { FormulaireCompteRendu } from "@/components/admin/projet/reunions/FormulaireCompteRendu";
import { lireFiche } from "@/components/admin/projet/reunions/lire";
import {
  completerComptes,
  LIGNES_VIDES_MODIFICATION,
  lignesVides,
} from "@/components/admin/projet/reunions/saisies";
import { BandeauProjet } from "@/components/admin/projet/socle/BandeauProjet";
import { Introuvable, PageReservee } from "@/components/admin/projet/socle/Etats";
import { listerComptesPresentables, listerComptesRendus } from "@/server/projet/actions/reunions";
import { LIBELLE_PLENIERE, nomCommission } from "@/server/projet/referentiel";

export const metadata: Metadata = { title: "Modifier le compte rendu" };

const CHEMIN = "/admin/projet/reunions";

export default async function PageModifierCompteRendu({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigerCompte();
  const { id } = await params;
  const compteRendu = await lireFiche(id);
  const retourListe = { href: CHEMIN, libelle: "Revenir aux réunions" };
  if (!compteRendu) return <Introuvable retour={retourListe} />;
  const fiche = `${CHEMIN}/${compteRendu.id}`;
  if (!compteRendu.droits.modifier) {
    return (
      <PageReservee
        texte={
          compteRendu.statut === "VALIDE"
            ? "Ce compte rendu est publié : son contenu est figé. Un administrateur peut le repasser en brouillon."
            : "Votre compte ne permet pas de modifier ce compte rendu."
        }
        retour={{ href: fiche, libelle: "Revenir au compte rendu" }}
      />
    );
  }

  const { commissionsCreables, peutCreerPleniere } = exigerResultat(
    await listerComptesRendus({ parPage: 1 }),
  );
  const { comptes } = exigerResultat(
    await listerComptesPresentables(
      compteRendu.commission ? { commission: compteRendu.commission } : {},
    ),
  );
  const commissions = [
    ...(peutCreerPleniere ? [{ valeur: "", libelle: LIBELLE_PLENIERE }] : []),
    ...commissionsCreables.map((c) => ({ valeur: c, libelle: nomCommission(c) })),
  ];

  return (
    <>
      <EnTetePage
        titre="Modifier le compte rendu"
        description={compteRendu.titre}
        parent={{ href: fiche, libelle: "Compte rendu" }}
      />
      <BandeauProjet />
      <FormulaireCompteRendu
        id={compteRendu.id}
        retour={`${fiche}/modifier`}
        commissions={commissions}
        comptes={completerComptes(comptes, [
          ...compteRendu.presents.comptes,
          ...compteRendu.actions.map((a) => a.responsable),
        ])}
        initial={{
          titre: compteRendu.titre,
          date: compteRendu.date,
          commission: compteRendu.commission ?? "",
          lieu: compteRendu.lieu ?? "",
          lienVisio: compteRendu.lienVisio ?? "",
          ordreDuJour: compteRendu.ordreDuJour ?? "",
          presentIds: compteRendu.presents.comptes.map((c) => c.id),
          invites: compteRendu.presents.invites.join("\n"),
          decisions: compteRendu.decisions.map((d) => d.texte.replace(/\s*\n\s*/g, " ")).join("\n"),
          actions: [
            ...compteRendu.actions.map((a) => ({
              id: a.id,
              libelle: a.libelle,
              commission: a.commission ?? "",
              responsable: a.responsable?.id ?? "",
              echeance: a.echeance ?? "",
              retirer: false,
              convertie: a.convertie,
            })),
            ...lignesVides(LIGNES_VIDES_MODIFICATION),
          ],
        }}
      />
    </>
  );
}
