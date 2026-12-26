import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";

import { Coque } from "@/components/admin/Coque";
import { EcranErreur } from "@/components/admin/EcranErreur";
import styles from "@/components/admin/EcranErreur.module.css";
import { exigerCompte } from "@/components/admin/garde";
import { droitsDuCompte } from "@/components/admin/navigation";
import { lireNombres } from "@/components/admin/pastilles";
import type { CompteConnecte } from "@/server/auth/garde";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { peutVoirSponsors } from "@/server/sponsors/droits";

/** Une lecture en échec masque l’entrée du menu sans casser la page. */
async function voitLeSponsoring(): Promise<boolean> {
  try {
    const profil = await profilSponsoringConnecte();
    return profil !== null && peutVoirSponsors(profil);
  } catch (erreur) {
    unstable_rethrow(erreur);
    return false;
  }
}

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
  const [nombres, sponsoring] = await Promise.all([lireNombres(), voitLeSponsoring()]);
  droitsDuCompte().sponsoring = sponsoring;

  return (
    <Coque compte={compte} nombres={nombres}>
      {children}
    </Coque>
  );
}
