import { revalidatePath } from "next/cache";

/**
 * À appeler après la validation en base d'une écriture, avec l'état public avant et après :
 * la page du comité n'est rafraîchie que si le profil y était ou y est.
 */
export function rafraichirSite(avant: boolean, apres: boolean): void {
  if (avant || apres) revalidatePath("/comite");
}
