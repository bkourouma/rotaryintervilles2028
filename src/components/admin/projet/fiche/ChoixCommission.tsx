import { Capsule } from "@/components/ui/Capsule";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { type CommissionId, nomCommission } from "@/server/projet/referentiel";

import styles from "./Fiche.module.css";

interface PropsChoixCommission {
  /** Page à relire avec la commission choisie. */
  action: string;
  commissions: readonly CommissionId[];
  choisie?: string;
  envoyer: string;
}

/**
 * Les personnes et les jalons proposés dépendent de la commission : un formulaire natif relit
 * la page avec elle (valeur d’une liste fermée, admise dans l’adresse). Sans JavaScript aussi.
 */
export function ChoixCommission({ action, commissions, choisie, envoyer }: PropsChoixCommission) {
  return (
    <form action={action} method="get" className={styles.formulaire}>
      <ListeDeroulante
        name="commission"
        label="Commission"
        required
        options={commissions.map((id) => ({ valeur: id, libelle: nomCommission(id) }))}
        defaultValue={choisie}
      />
      <Capsule type="submit" couleur="jaune">
        {envoyer}
      </Capsule>
    </form>
  );
}
