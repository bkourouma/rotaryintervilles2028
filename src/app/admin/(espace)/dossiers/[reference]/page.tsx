import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ActionAnnulation } from "@/components/admin/ActionsPaiement";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { Faits, faitTelephone, Resume, Section } from "@/components/admin/dossiers/Fiche";
import {
  numerosDePaiement,
  Paiements,
  PaiementsAVerifier,
} from "@/components/admin/dossiers/Paiements";
import { Participants } from "@/components/admin/dossiers/Participants";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { accorder } from "@/components/admin/format";
import { exigerCompte, exigerResultat, sessionRefusee } from "@/components/admin/garde";
import { Historique } from "@/components/admin/historique/Historique";
import { StatutInscription } from "@/components/admin/Statut";
import { lienInscription, lireReference } from "@/components/admin/url";
import { LienCourriel, Montant } from "@/components/admin/Valeurs";
import { detailDossier } from "@/server/actions/admin";
import { nomsDuComite } from "@/server/actions/comptes";
import { LIBELLES_TYPE_DOSSIER } from "@/server/validation/constantes";

interface Props {
  params: Promise<{ reference: string }>;
}

async function referenceDemandee(params: Props["params"]): Promise<string | undefined> {
  const reference = lireReference((await params).reference.toUpperCase());
  return reference?.startsWith("DAL-") ? reference : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const reference = await referenceDemandee(params);
  return { title: reference ? `Dossier ${reference}` : "Introuvable" };
}

export default async function PageDossier({ params }: Props) {
  await exigerCompte();
  const reference = await referenceDemandee(params);
  if (!reference) notFound();
  const resultat = await detailDossier(reference);
  if (!resultat.ok && !sessionRefusee(resultat) && resultat.erreurs._global) {
    if (resultat.erreurs._global.includes("Dossier introuvable.")) notFound();
  }
  const { dossier, journal } = exigerResultat(resultat);
  const { noms } = exigerResultat(await nomsDuComite());

  const inscription = {
    reference: dossier.reference,
    statut: dossier.statut,
    montantFcfa: dossier.montantTotalFcfa,
  };
  const retour = lienInscription(dossier.reference);

  return (
    <>
      <EnTetePage
        titre={`Dossier ${dossier.reference}`}
        parent={{ href: "/admin/dossiers", libelle: "Dossiers" }}
      />
      <BandeauResultat />
      <Resume>
        <StatutInscription statut={dossier.statut} />
        <p>
          Total <Montant valeur={dossier.montantTotalFcfa} />
        </p>
        <p>
          {LIBELLES_TYPE_DOSSIER[dossier.type]},{" "}
          {accorder(dossier.participants.length, "participant")}
        </p>
      </Resume>
      <PaiementsAVerifier
        paiements={dossier.paiements}
        inscription={inscription}
        retour={retour}
      />

      <Section titre="Payeur">
        <Faits
          faits={[
            { terme: "Nom", fait: `${dossier.payeurNom} ${dossier.payeurPrenoms}` },
            faitTelephone(dossier.payeurTelephone),
            { terme: "E-mail", fait: <LienCourriel adresse={dossier.payeurEmail} />, large: true },
          ]}
        />
      </Section>
      <Paiements
        paiements={dossier.paiements}
        inscription={inscription}
        noms={noms}
        retour={retour}
      />
      <Section titre="Participants">
        <Participants participants={dossier.participants} />
      </Section>
      <Section titre="Annulation">
        <ActionAnnulation
          inscription={inscription}
          paiementsAVerifier={
            dossier.paiements.filter((paiement) => paiement.statut === "A_VERIFIER").length
          }
          retour={retour}
        />
      </Section>
      <Section titre="Historique">
        <Historique
          creeLe={dossier.createdAt}
          journal={journal}
          reperes={{
            paiements: numerosDePaiement(dossier.paiements),
            participants: new Map(
              dossier.participants.map((p) => [p.id, `${p.nom} ${p.prenoms}`]),
            ),
          }}
        />
      </Section>
    </>
  );
}
