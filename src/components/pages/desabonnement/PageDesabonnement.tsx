import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";

import { Confirmation } from "./Confirmation";
import styles from "./Desabonnement.module.css";

export function PageDesabonnement({ jeton }: { jeton: string | null }) {
  return (
    <div className={styles.page}>
      <Titre niveau={1}>Désabonnement</Titre>
      {jeton === null ? (
        <>
          <Texte>
            Ce lien de désabonnement est incomplet. Ouvrez-le de nouveau depuis le message reçu,
            ou écrivez au comité.
          </Texte>
          <Capsule href="/contact">Écrire au comité</Capsule>
        </>
      ) : (
        <Confirmation jeton={jeton} />
      )}
    </div>
  );
}
