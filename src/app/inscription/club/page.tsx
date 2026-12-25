import type { Metadata } from "next";
import Link from "next/link";

import { COTISATION_CLUB_FCFA } from "@/content/formules";
import { formatFCFA } from "@/lib/format";

export const metadata: Metadata = {
  title: "Inscription d’un club · Daloa 2028",
};

export default function PageInscriptionClub() {
  return (
    <main>
      <h1>Inscription d’un club</h1>
      <p>L’inscription des clubs sera bientôt disponible.</p>
      <p>Cotisation à taux unique par club : {formatFCFA(COTISATION_CLUB_FCFA)}.</p>
      <p>
        <Link href="/">Retour à l’accueil</Link>
      </p>
    </main>
  );
}
