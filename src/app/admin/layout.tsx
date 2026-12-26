import type { Metadata } from "next";
import type { ReactNode } from "react";

import styles from "@/components/admin/Outil.module.css";

export const metadata: Metadata = {
  title: { template: "%s · Espace du comité", default: "Espace du comité · Daloa 2028" },
  description: "Espace réservé au comité d’organisation.",
  robots: { index: false, follow: false },
  // Une référence de dossier ne part pas vers un autre site avec un lien suivi.
  referrer: "same-origin",
};

// Jamais de rendu figé ni partagé : tout dépend de la session.
export const dynamic = "force-dynamic";

export default function LayoutAdmin({ children }: { children: ReactNode }) {
  return <div className={styles.outil}>{children}</div>;
}
