import { EtatVide } from "@/components/admin/EtatVide";
import { CHEMIN_ARRETES } from "@/components/admin/finances/arretes/chemins";
import { Capsule } from "@/components/ui/Capsule";

export default function ArreteIntrouvable() {
  return (
    <EtatVide
      niveau={1}
      titre="Arrêté introuvable"
      actions={
        <Capsule href={CHEMIN_ARRETES} couleur="lilas" taille="s">
          Voir les arrêtés
        </Capsule>
      }
    >
      Cette adresse ne correspond à aucun arrêté des comptes.
    </EtatVide>
  );
}
