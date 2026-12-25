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
import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat, sessionRefusee } from "@/components/admin/garde";
import { Historique } from "@/components/admin/historique/Historique";
import { StatutInscription } from "@/components/admin/Statut";
import { lienInscription, lireReference } from "@/components/admin/url";
import { LienCourriel, Montant } from "@/components/admin/Valeurs";
import { detailInscriptionClub } from "@/server/actions/admin";
import { nomsDuComite } from "@/server/actions/comptes";

interface Props {
  params: Promise<{ reference: string }>;
}

async function referenceDemandee(params: Props["params"]): Promise<string | undefined> {
  const reference = lireReference((await params).reference.toUpperCase());
  return reference?.startsWith("CLB-") ? reference : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const reference = await referenceDemandee(params);
  return { title: reference ? `Club ${reference}` : "Introuvable" };
}

export default async function PageClub({ params }: Props) {
  await exigerCompte();
  const reference = await referenceDemandee(params);
  if (!reference) notFound();
  const resultat = await detailInscriptionClub(reference);
  if (!resultat.ok && !sessionRefusee(resultat) && resultat.erreurs._global) {
    if (resultat.erreurs._global.includes("Inscription de club introuvable.")) notFound();
  }
  const { inscription: club, journal } = exigerResultat(resultat);
  const { noms } = exigerResultat(await nomsDuComite());

  const inscription = {
    reference: club.reference,
    statut: club.statut,
    montantFcfa: club.montantFcfa,
  };
  const retour = lienInscription(club.reference);

  return (
    <>
      <EnTetePage
        titre={club.nomClub}
        description={`Inscription de club ${club.reference}, ${club.ville}`}
        parent={{ href: "/admin/clubs", libelle: "Clubs" }}
      />
      <BandeauResultat />
      <Resume>
        <StatutInscription statut={club.statut} />
        <p>
          Cotisation <Montant valeur={club.montantFcfa} />
        </p>
      </Resume>
      <PaiementsAVerifier
        paiements={club.paiements}
        inscription={inscription}
        retour={retour}
      />

      <Section titre="Contact">
        <Faits
          faits={[
            { terme: "Nom", fait: `${club.contactNom} ${club.contactPrenoms}` },
            { terme: "Fonction", fait: club.contactFonction },
            faitTelephone(club.contactTelephone),
            { terme: "Délégués annoncés", fait: club.nombreDelegues ?? "Non précisé" },
            { terme: "E-mail", fait: <LienCourriel adresse={club.contactEmail} />, large: true },
          ]}
        />
      </Section>
      <Paiements
        paiements={club.paiements}
        inscription={inscription}
        noms={noms}
        retour={retour}
      />
      <Section titre="Annulation">
        <ActionAnnulation
          inscription={inscription}
          paiementsAVerifier={
            club.paiements.filter((paiement) => paiement.statut === "A_VERIFIER").length
          }
          retour={retour}
        />
      </Section>
      <Section titre="Historique">
        <Historique
          creeLe={club.createdAt}
          journal={journal}
          reperes={{ paiements: numerosDePaiement(club.paiements) }}
        />
      </Section>
    </>
  );
}
