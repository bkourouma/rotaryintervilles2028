"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { appelerAction } from "@/components/inscription/commun/appel";
import { BarreActions } from "@/components/inscription/commun/BarreActions";
import { ErreurGenerale } from "@/components/inscription/commun/ErreurGenerale";
import { Capsule } from "@/components/ui/Capsule";
import { confirmerPaiementSimule, refuserPaiementSimule } from "@/server/actions/paiement";
import type { Erreurs } from "@/server/types";

import { adresseRetour, creerVerrou, regrouperErreurs } from "./logique";
import styles from "./Paiement.module.css";

/** Boutons de la simulation : ils jouent le rôle de la réponse de paiement. */
export function Simulation({ transactionId }: { transactionId: string }) {
  const router = useRouter();
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [enCours, setEnCours] = useState(false);
  const [verrou] = useState(creerVerrou);

  async function decider(issue: "succes" | "echec") {
    if (!verrou.prendre()) return;
    setEnCours(true);
    setErreurs({});
    const action = issue === "succes" ? confirmerPaiementSimule : refuserPaiementSimule;
    const resultat = await appelerAction(() => action(transactionId));
    if (resultat.ok) {
      // Remplace l’historique : le retour arrière ne ramène pas à un paiement terminé.
      router.replace(adresseRetour(resultat.reference, issue));
      return;
    }
    verrou.rendre();
    setEnCours(false);
    setErreurs(regrouperErreurs(resultat.erreurs, []));
  }

  return (
    <>
      <ErreurGenerale erreurs={erreurs} />
      <p role="status" className="lecteur-seul">
        {enCours ? "Enregistrement de la réponse simulée…" : ""}
      </p>
      <BarreActions statique>
        <Capsule
          className={styles.action}
          icone="coche"
          onClick={() => decider("succes")}
          aria-disabled={enCours}
        >
          Confirmer
        </Capsule>
        <Capsule
          className={styles.action}
          couleur="lilas"
          icone="croix"
          onClick={() => decider("echec")}
          aria-disabled={enCours}
        >
          Refuser
        </Capsule>
      </BarreActions>
    </>
  );
}
