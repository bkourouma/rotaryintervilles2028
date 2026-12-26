import {
  activite,
  administrateur,
  echange,
  entreprise,
  habiliteSponsoring,
  membre,
  seConnecter,
  viderSponsors,
} from "./sponsors/helpers";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/planificateur/route";
import { executerFile } from "@/server/communication/campagnes/lancement";
import { db } from "@/server/db";
import { ajouterJours, aujourdhui } from "@/server/projet/dates";
import { executerRappels } from "@/server/projet/rappels";
import { emettreRelances } from "@/server/sponsors/echanges/relances";

vi.mock("next/headers", async () => (await import("./sponsors/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Les vraies tâches, espionnées pour pouvoir en faire échouer une.
vi.mock("@/server/communication/campagnes/lancement", async (originel) => {
  const reel = await originel<typeof import("@/server/communication/campagnes/lancement")>();
  return { ...reel, executerFile: vi.fn(reel.executerFile) };
});
vi.mock("@/server/projet/rappels", async (originel) => {
  const reel = await originel<typeof import("@/server/projet/rappels")>();
  return { ...reel, executerRappels: vi.fn(reel.executerRappels) };
});
vi.mock("@/server/sponsors/echanges/relances", async (originel) => {
  const reel = await originel<typeof import("@/server/sponsors/echanges/relances")>();
  return { ...reel, emettreRelances: vi.fn(reel.emettreRelances) };
});

const secret = randomBytes(32).toString("hex");

beforeEach(async () => {
  await viderSponsors();
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", secret);
  // Aucun envoi réel.
  vi.stubEnv("SMTP_HOST", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const appeler = (authorization?: string) =>
  POST(
    new Request("http://localhost/api/planificateur", {
      method: "POST",
      headers: authorization ? { authorization } : {},
    }),
  );

/** Une relance de sponsor due et une activité en retard. */
async function semer() {
  const porteur = await habiliteSponsoring();
  const societe = await entreprise({ creeParId: porteur.id, porteurId: porteur.id });
  await echange({
    entrepriseId: societe.id,
    auteurId: porteur.id,
    relanceLe: ajouterJours(aujourdhui(), -1),
  });
  const equipier = await membre("transport");
  await activite({
    auteurId: equipier.id,
    titre: "Activité fictive",
    responsableId: equipier.id,
    echeance: ajouterJours(aujourdhui(), -1),
  });
}

function nombresSeuls(valeur: unknown): void {
  if (typeof valeur === "object" && valeur !== null) Object.values(valeur).forEach(nombresSeuls);
  else expect(typeof valeur).toBe("number");
}

const taches = () => [executerRappels, executerFile, emettreRelances];

describe("POST /api/planificateur", () => {
  it("refuse sans le secret, même à un administrateur, sans rien lancer", async () => {
    await semer();
    await seConnecter(await administrateur());
    const faux = [undefined, "Bearer faux", `Bearer ${secret}x`, `Basic ${secret}`, secret];
    for (const entete of faux) {
      const reponse = await appeler(entete);
      expect(reponse.status).toBe(401);
      expect(reponse.headers.get("cache-control")).toBe("no-store");
      await expect(reponse.json()).resolves.toEqual({
        ok: false,
        erreurs: { _global: ["Accès refusé."] },
      });
    }
    vi.stubEnv("CRON_SECRET", "trop-court");
    expect((await appeler("Bearer trop-court")).status).toBe(401);
    for (const tache of taches()) expect(tache).not.toHaveBeenCalled();
    expect(await db.notification.count()).toBe(0);
  });

  it("lance les trois tâches et ne renvoie que des nombres", async () => {
    await semer();
    const reponse = await appeler(`Bearer ${secret}`);
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("cache-control")).toBe("no-store");
    const { ok, ...bilans } = await reponse.json();
    expect(ok).toBe(true);
    expect(bilans).toMatchObject({
      relances: 1,
      rappels: { notifications: { enRetard: 1 } },
      file: { traites: 0 },
    });
    nombresSeuls(bilans);
  });

  it.each([
    ["relances", emettreRelances],
    ["rappels", executerRappels],
    ["file", executerFile],
  ] as const)("isole l'échec de « %s » et le signale sans détail", async (nom, tache) => {
    const consigne = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked<() => Promise<unknown>>(tache).mockRejectedValueOnce(new Error("SECRET interne"));
    const reponse = await appeler(`Bearer ${secret}`);
    expect(reponse.status).toBe(500);
    expect(reponse.headers.get("cache-control")).toBe("no-store");
    const corps = await reponse.json();
    expect(corps).toMatchObject({ ok: false, echecs: 1 });
    expect(Object.keys(corps)).not.toContain(nom);
    for (const autre of ["relances", "rappels", "file"].filter((n) => n !== nom)) {
      expect(corps).toHaveProperty(autre);
    }
    for (const appelee of taches()) expect(appelee).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([corps, consigne.mock.calls])).not.toContain("SECRET");
  });

  it("n'accepte que POST", async () => {
    const route = await import("@/app/api/planificateur/route");
    expect(Object.keys(route)).toEqual(["POST"]);
  });
});
