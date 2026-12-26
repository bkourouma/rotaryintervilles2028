/**
 * `globalSetup` de vitest : un dossier temporaire propre à chaque lancement.
 *
 * TEMP, TMP et TMPDIR sont redirigés vers ce dossier avant la création des
 * processus de test (et de leurs sous-processus), qui en héritent : tout ce qui
 * passe par `os.tmpdir()` y atterrit. Le dossier entier est supprimé à la fin,
 * que les tests réussissent ou non. Son nom est tiré au hasard : deux
 * lancements simultanés ne se gênent pas.
 *
 * Un lancement tué de force (sans arrêt propre) peut laisser son dossier.
 */
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const PREFIXE_DOSSIER_LANCEMENT = "daloa-lancement-";

const VARIABLES = ["TEMP", "TMP", "TMPDIR"] as const;

export default function preparerDossierTemporaire(): () => Promise<void> {
  const dossier = mkdtempSync(join(tmpdir(), PREFIXE_DOSSIER_LANCEMENT));
  const anciennes = VARIABLES.map((nom) => [nom, process.env[nom]] as const);
  for (const nom of VARIABLES) process.env[nom] = dossier;

  return async () => {
    for (const [nom, valeur] of anciennes) {
      if (valeur === undefined) delete process.env[nom];
      else process.env[nom] = valeur;
    }
    // Sous Windows, un fichier SQLite peut rester verrouillé quelques instants :
    // rm réessaie. Un échec persistant est signalé sans masquer le résultat.
    try {
      await rm(dossier, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    } catch (erreur) {
      console.warn(
        `Dossier temporaire des tests non supprimé : ${dossier}\n${
          erreur instanceof Error ? erreur.message : String(erreur)
        }`,
      );
    }
  };
}
