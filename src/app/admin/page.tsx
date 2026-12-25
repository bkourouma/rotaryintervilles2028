import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Espace du comité · Daloa 2028",
  robots: { index: false, follow: false },
};

export default function PageAdmin() {
  return (
    <main>
      <h1>Espace du comité</h1>
      <p>Cet espace sera bientôt disponible.</p>
      <p>
        <Link href="/">Retour à l’accueil</Link>
      </p>
    </main>
  );
}
