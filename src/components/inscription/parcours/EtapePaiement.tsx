import type { DossierMemorise } from "@/components/inscription/commun/memoire";
import { BlocPaiement } from "@/components/inscription/paiement/BlocPaiement";
import type { ModePaiement } from "@/components/inscription/paiement/mode";
import { ReferenceAGarder } from "@/components/inscription/paiement/ReferenceAGarder";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import type { StatutDossier } from "@/server/validation/constantes";

import styles from "./Parcours.module.css";

export function EtapePaiement({
  mode,
  dossier,
  surStatut,
}: {
  mode: ModePaiement;
  dossier: DossierMemorise;
  surStatut: (statut: StatutDossier, montantFcfa: number) => void;
}) {
  return (
    <>
      <ReferenceAGarder reference={dossier.reference} email={dossier.email} />
      <BlocPaiement
        mode={mode}
        genre="dossier"
        reference={dossier.reference}
        email={dossier.email}
        montantFcfa={dossier.montantFcfa}
        virementRequis={dossier.virementRequis}
        onStatut={surStatut}
      />
    </>
  );
}

/** Pour qui revient sur la page avec un dossier déjà créé. */
export function AutreInscription({ surClic }: { surClic: () => void }) {
  return (
    <div className={styles.autre}>
      <Texte taille="s">
        Une autre personne à inscrire ? Notez d’abord cette référence : l’inscription ci-dessus
        reste enregistrée.
      </Texte>
      <Capsule couleur="lilas" taille="s" onClick={surClic}>
        Faire une autre inscription
      </Capsule>
    </div>
  );
}
