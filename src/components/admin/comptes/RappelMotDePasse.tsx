import Link from "next/link";

import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";

import { exigerCompte } from "../garde";
import { MON_COMPTE } from "../navigation";
import { rappelMasque } from "./cookiesComite";
import styles from "./RappelMotDePasse.module.css";
import { masquerRappel } from "./soumissions";

/**
 * Invitation discrète, à poser telle quelle dans une page : le moteur ne sait pas si le mot de
 * passe est encore l’initial. Ne rend rien si ce compte l’a masquée sur cet appareil.
 */
export async function RappelMotDePasse() {
  const { acteur } = await exigerCompte();
  if (await rappelMasque(acteur)) return null;

  return (
    <aside className={styles.rappel} aria-label="Rappel sur votre mot de passe">
      <p>
        {espacer("Toujours le mot de passe reçu du comité ?")}{" "}
        <Link href={MON_COMPTE} className={styles.lien}>
          Changez-le
        </Link>
      </p>
      <form action={masquerRappel}>
        <Capsule type="submit" couleur="eau" taille="s" icone="croix" className={styles.masquer}>
          Masquer
        </Capsule>
      </form>
    </aside>
  );
}
