import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";

/**
 * Capsule de la légende du plan. Un lien natif, et non `Capsule` : la navigation de Next par
 * `pushState` ne met pas à jour `:target`, qui allume l’île choisie.
 */
export function CapsuleIle({ code, children }: { code: string; children: string }) {
  return (
    <a href={`#${code}`} className={`${capsule.capsule} ${capsule.terre} ${capsule.m}`}>
      <span className={capsule.libelle}>{children}</span>
      <Pastille icone="repere" />
    </a>
  );
}
