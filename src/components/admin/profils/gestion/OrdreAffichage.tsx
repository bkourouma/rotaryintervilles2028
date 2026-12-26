"use client";

import { useActionState } from "react";

import { CHAMP_RETOUR, ETAT_INITIAL } from "@/components/admin/etatFormulaire";
import { apostrophes } from "@/components/admin/format";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";

import { CHEMINS_PROFILS } from "../commun/chemins";
import { ordonner } from "./actions";
import styles from "./Gestion.module.css";

export function OrdreAffichage({ compteId, ordre }: { compteId: string; ordre: number | null }) {
  const retour = CHEMINS_PROFILS.corriger(compteId);
  const [etat, soumettre, attente] = useActionState(
    ordonner,
    ETAT_INITIAL,
    `${retour}#ordre-affichage`,
  );
  const erreur = Object.values(etat.erreurs ?? {})
    .flat()
    .map(apostrophes)
    .join(" ");
  return (
    <form action={soumettre} className={styles.ordre} aria-busy={attente || undefined}>
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      <input type="hidden" name="compteId" value={compteId} />
      <Champ
        id="ordre-affichage"
        name="ordre"
        label="Ordre d’affichage"
        aide="De 0 à 9999 : le plus petit d’abord. Vide : après les profils ordonnés."
        inputMode="numeric"
        maxLength={4}
        autoComplete="off"
        defaultValue={etat.valeurs?.ordre ?? ordre ?? ""}
        erreur={erreur || undefined}
      />
      <Capsule type="submit" couleur="lilas" icone="coche" disabled={attente}>
        {attente ? "Enregistrement…" : "Enregistrer l’ordre"}
      </Capsule>
    </form>
  );
}
