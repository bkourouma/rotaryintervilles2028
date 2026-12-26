/**
 * Socle des tests de la communication et des profils. À importer EN PREMIER. Il s'appuie
 * sur `../projet/helpers` (base isolée, comptes fictifs, session simulée), dont il
 * réexporte tout : un test n'importe que ce fichier.
 *
 * En-tête à recopier dans chaque fichier de test qui appelle une action ou une route :
 *
 *   import { habilite, seConnecter, viderCommunication } from "./helpers";
 *
 *   vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
 *   vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
 *
 *   beforeEach(viderCommunication);
 */
import { compte, viderProjet } from "../projet/helpers";

export * from "../projet/helpers";

const base = async () => (await import("@/server/db")).db;

/** Vide les tables de la communication et des profils, puis toutes les autres. */
export async function viderCommunication(): Promise<void> {
  const db = await base();
  await db.$transaction([
    db.destinataireCampagne.deleteMany(),
    db.campagne.deleteMany(),
    db.modeleMessage.deleteMany(),
    db.contactCommunication.deleteMany(),
    db.profilComite.deleteMany(),
  ]);
  await viderProjet();
}

/** Compte MEMBRE habilité « communication », sans commission. */
export async function habilite(surcharges: Parameters<typeof compte>[0] = {}) {
  const { id } = await compte({ nom: "Habilité Fictif", ...surcharges });
  return (await base()).compteComite.update({ where: { id }, data: { communication: true } });
}
