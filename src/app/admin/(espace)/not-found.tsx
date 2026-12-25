import type { Metadata } from "next";

import { EtatVide } from "@/components/admin/EtatVide";
import { Capsule } from "@/components/ui/Capsule";

export const metadata: Metadata = { title: "Introuvable" };

export default function IntrouvableEspace() {
  return (
    <EtatVide
      niveau={1}
      titre="Rien à cette adresse"
      actions={
        <>
          <Capsule href="/admin/dossiers">Dossiers</Capsule>
          <Capsule href="/admin/clubs" couleur="lilas">
            Clubs
          </Capsule>
        </>
      }
    >
      Vérifiez la référence : elle commence par « DAL- » pour un dossier, par « CLB- » pour un
      club. La recherche des listes la retrouve aussi.
    </EtatVide>
  );
}
