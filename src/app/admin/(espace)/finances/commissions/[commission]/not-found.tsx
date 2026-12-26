import { EtatVide } from "@/components/admin/EtatVide";
import { Capsule } from "@/components/ui/Capsule";

export default function CommissionIntrouvable() {
  return (
    <EtatVide
      niveau={1}
      titre="Commission introuvable"
      actions={<Capsule href="/admin/finances">Voir le budget</Capsule>}
    >
      Aucune commission à cette adresse.
    </EtatVide>
  );
}
