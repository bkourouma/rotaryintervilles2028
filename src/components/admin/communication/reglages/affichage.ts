// Qui peut recevoir l’habilitation « communication ». Module pur.
import type { CompteVue } from "@/server/comptes";
import type { CompteHabilite } from "@/server/communication/habilitations";

/**
 * Comptes actifs, pas encore habilités. Un administrateur a déjà ces droits : il n’est pas
 * proposé.
 */
export function comptesAHabiliter(
  comptes: readonly CompteVue[],
  habilites: readonly Pick<CompteHabilite, "id">[],
): CompteVue[] {
  const deja = new Set(habilites.map(({ id }) => id));
  return comptes.filter(
    (compte) => compte.actif && compte.role !== "ADMINISTRATEUR" && !deja.has(compte.id),
  );
}
