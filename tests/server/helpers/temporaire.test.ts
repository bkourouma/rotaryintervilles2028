import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import preparerDossierTemporaire, { PREFIXE_DOSSIER_LANCEMENT } from "./temporaire";

describe("dossier temporaire du lancement", () => {
  it("les processus de test écrivent dans le dossier du lancement", () => {
    expect(basename(tmpdir()).startsWith(PREFIXE_DOSSIER_LANCEMENT)).toBe(true);
  });

  it("redirige vers un dossier neuf, puis le supprime avec son contenu", async () => {
    const avant = tmpdir();
    const nettoyer = preparerDossierTemporaire();
    const dossier = tmpdir();
    expect(dirname(dossier)).toBe(avant);
    writeFileSync(join(mkdtempSync(join(dossier, "reste-")), "fichier"), "x");

    await nettoyer();

    expect(existsSync(dossier)).toBe(false);
    expect(tmpdir()).toBe(avant);
  });
});
