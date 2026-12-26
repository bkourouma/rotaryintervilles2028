import { EtatVide } from "@/components/admin/EtatVide";
import { CHEMIN_ENTREPRISES } from "@/components/admin/sponsors/chemins";
import { Capsule } from "@/components/ui/Capsule";

export default function EntrepriseIntrouvable() {
  return (
    <EtatVide
      niveau={1}
      titre="Entreprise introuvable"
      actions={<Capsule href={CHEMIN_ENTREPRISES}>Voir les entreprises</Capsule>}
    >
      Aucune entreprise à cette adresse. Retrouvez-la dans la liste.
    </EtatVide>
  );
}
