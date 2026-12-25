import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Inscription · Daloa 2028",
};

export default function PageInscription() {
  return (
    <main>
      <h1>Inscription</h1>
      <p>L’inscription en ligne sera bientôt disponible.</p>
      <p>
        <Link href="/">Retour à l’accueil</Link>
      </p>
    </main>
  );
}
