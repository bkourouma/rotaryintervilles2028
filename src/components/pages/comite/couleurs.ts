import type { CouleurLobe } from "@/components/ui/Lobe";

const COULEURS = ["terre", "lilas", "jaune", "terre"] as const satisfies readonly CouleurLobe[];

/** Un pôle garde sa couleur partout dans la page, avec ou sans profils publiés. */
export const couleurDuPole = (rang: number) => COULEURS[rang % COULEURS.length];
