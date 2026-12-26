import type { Metadata } from "next";

import { lireJeton } from "@/components/pages/desabonnement/lireJeton";
import { PageDesabonnement } from "@/components/pages/desabonnement/PageDesabonnement";

/** Jamais mise en cache : la page dépend du jeton de l’adresse. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Désabonnement · Daloa 2028",
  robots: { index: false, follow: false },
  // Le jeton est dans l’adresse : le référent se limite à l’origine du site. Ne pas passer à
  // « no-referrer » : le navigateur enverrait alors `Origin: null` avec le formulaire sans
  // JavaScript, et Next refuserait l’action.
  referrer: "strict-origin",
};

// L’affichage ne désabonne jamais : les messageries ouvrent les liens d’avance.
export default async function DesabonnementPage({
  searchParams,
}: {
  searchParams: Promise<{ jeton?: string | string[] }>;
}) {
  return <PageDesabonnement jeton={lireJeton((await searchParams).jeton)} />;
}
