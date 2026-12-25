import { afterEach, describe, expect, it, vi } from "vitest";

import {
  definirMailer,
  envoyerConfirmationInscription,
  envoyerConfirmationPaiement,
  mailerConsole,
} from "@/server/courriels";

const DONNEES = {
  reference: "DAL-00000000",
  email: "essai@example.test",
  prenoms: "Fictif",
  nom: "Essai",
  montantFcfa: 70_000,
};
const PERSONNELLES = [DONNEES.reference, DONNEES.email, DONNEES.prenoms, DONNEES.nom];

function espionnerConsole() {
  return (["log", "info", "warn", "error", "debug"] as const).map((methode) =>
    vi.spyOn(console, methode).mockImplementation(() => {}),
  );
}

function journal(espions: ReturnType<typeof espionnerConsole>): string[] {
  return espions.flatMap((e) => e.mock.calls.map((appel) => appel.map(String).join(" ")));
}

afterEach(() => {
  definirMailer(mailerConsole);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each([
  ["confirmation-inscription", envoyerConfirmationInscription],
  ["confirmation-paiement", envoyerConfirmationPaiement],
])("journaux du courriel %s", (type, envoyer) => {
  it("en production, écrit une seule ligne sans donnée personnelle", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const espions = espionnerConsole();
    await envoyer(DONNEES);
    const lignes = journal(espions);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toContain(type);
    expect(lignes[0]).toContain("n'est pas branché");
    expect(lignes[0]).not.toContain("\n");
    for (const valeur of PERSONNELLES) expect(lignes[0]).not.toContain(valeur);
  });

  it("en production, ne recopie pas l'erreur d'envoi", async () => {
    vi.stubEnv("NODE_ENV", "production");
    definirMailer({
      envoyer: async (c) => {
        throw new Error(`refus pour ${c.a} : ${c.sujet}`);
      },
    });
    const espions = espionnerConsole();
    await envoyer(DONNEES);
    const lignes = journal(espions);
    expect(lignes).toEqual([`Échec d'envoi du courriel (${type}) : Error.`]);
  });

  it("hors production, écrit le message complet", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const espions = espionnerConsole();
    await envoyer(DONNEES);
    const texte = journal(espions).join("\n");
    for (const valeur of PERSONNELLES) expect(texte).toContain(valeur);
  });
});
