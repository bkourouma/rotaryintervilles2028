import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { FocusTitre } from "@/components/inscription/commun/FocusTitre";
import styles from "@/components/inscription/paiement/Paiement.module.css";
import { Simulation } from "@/components/inscription/paiement/Simulation";
import { Bandeau } from "@/components/ui/Bandeau";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { formatFCFA } from "@/lib/format";
import { obtenirPaiementSimule } from "@/server/actions/paiement";
import { choisirPrestataire } from "@/server/paiement/configuration";

export const metadata: Metadata = {
  title: "Simulation de paiement · Daloa 2028",
  robots: { index: false, follow: false },
};

export default async function PageSimulation({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  // Décidé à chaque requête, jamais à la compilation.
  await connection();
  if (choisirPrestataire() !== "SIMULATION") notFound();

  const { ref } = await searchParams;
  const paiement = await obtenirPaiementSimule(ref);

  return (
    <div className={styles.bloc}>
      <FocusTitre />
      <Titre niveau={1} taille="m" tabIndex={-1}>
        Paiement simulé
      </Titre>
      <Bandeau titre="Ceci est une simulation.">
        Aucun argent n’est débité. Cette page sert aux essais du site.
      </Bandeau>

      {paiement.ok ? (
        <>
          <ListeFaits
            className={styles.faits}
            faits={[
              { terme: "Référence", fait: paiement.reference },
              { terme: "Montant simulé", fait: formatFCFA(paiement.montantFcfa) },
            ]}
          />
          {paiement.statut === "INITIE" ? (
            <Simulation transactionId={paiement.transactionId} />
          ) : (
            <Texte>Ce paiement simulé est terminé. Relancez un paiement depuis le suivi.</Texte>
          )}
        </>
      ) : (
        <Bandeau type="erreur">{paiement.erreurs._global?.join(" ")}</Bandeau>
      )}

      <Texte taille="s">
        <Link href="/inscription/suivi" className={styles.lien}>
          Voir le suivi de mon inscription
        </Link>
      </Texte>
    </div>
  );
}
