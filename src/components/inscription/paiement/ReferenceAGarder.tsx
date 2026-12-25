import { Texte } from "@/components/ui/Texte";

import styles from "./Paiement.module.css";

/** La référence juste après l’enregistrement, avant de payer. */
export function ReferenceAGarder({ reference, email }: { reference: string; email: string }) {
  return (
    <div className={styles.reference}>
      <Texte taille="s">Votre référence, à noter</Texte>
      <p className={styles.code}>{reference}</p>
      <p className={styles.adresse}>
        Avec l’adresse <span>{email}</span>, elle permet de retrouver l’inscription.
      </p>
    </div>
  );
}
