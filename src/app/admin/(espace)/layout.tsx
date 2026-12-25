import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";

import { Coque } from "@/components/admin/Coque";
import { EcranErreur } from "@/components/admin/EcranErreur";
import styles from "@/components/admin/EcranErreur.module.css";
import { exigerCompte } from "@/components/admin/garde";
import { listerPaiementsAVerifier } from "@/server/actions/admin";
import type { CompteConnecte } from "@/server/auth/garde";

/**
 * Pas de `loading.tsx` dans ce groupe : sans JavaScript, les pages arriveraient en morceaux
 * masqués. L’attente s’affiche sur les liens (`Attente`). Sans session, la réponse est un 307.
 * Chaque page appelle aussi `exigerCompte`.
 */
export default async function LayoutEspace({ children }: { children: ReactNode }) {
  let compte: CompteConnecte;
  try {
    compte = await exigerCompte();
  } catch (erreur) {
    unstable_rethrow(erreur);
    // Base indisponible : `error.tsx` ne couvre pas la mise en page de son propre niveau.
    return (
      <main className={styles.seul}>
        <EcranErreur />
      </main>
    );
  }
  const file = await listerPaiementsAVerifier({ parPage: 1 });

  return (
    <Coque compte={compte} aVerifier={file.ok ? file.total : null}>
      {children}
    </Coque>
  );
}
