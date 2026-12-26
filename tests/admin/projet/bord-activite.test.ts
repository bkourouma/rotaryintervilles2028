import { activite, membre, profilDe, viderProjet } from "../../server/projet/helpers";

import { beforeEach, expect, it, vi } from "vitest";

import { lireActiviteRecente } from "@/components/admin/projet/bord/activiteRecente";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("../../server/projet/helpers")).enTetesSimules);

beforeEach(viderProjet);

it("ne montre que l’historique des commissions visibles, 5 entrées au plus", async () => {
  const compte = await membre("transport");
  const siennes = await activite({ auteurId: compte.id, titre: "Visible" });
  const autre = await activite({ auteurId: compte.id, titre: "Cachée", commission: "finances" });
  const champs = ["creation", "titre", "description", "priorite", "statut", "echeance", "jalon"];
  await db.historiqueActivite.createMany({
    data: [siennes, autre].flatMap(({ id }) =>
      champs.map((champ) => ({ activiteId: id, auteurId: compte.id, champ, apres: "x" })),
    ),
  });

  const entrees = await lireActiviteRecente(await profilDe(compte));
  expect(entrees).toHaveLength(5);
  expect(entrees.every((e) => e.activiteId === siennes.id)).toBe(true);
});

it("fusionne les changements répétés d’un auteur sur le même champ, le plus récent devant", async () => {
  const compte = await membre("transport");
  const collegue = await membre("transport");
  const { id } = await activite({ auteurId: compte.id, titre: "Visible" });
  const ligne = (auteurId: string, champ: string, apres: string, minute: number) => ({
    activiteId: id,
    auteurId,
    champ,
    apres,
    createdAt: new Date(Date.UTC(2027, 0, 1, 10, minute)),
  });
  await db.historiqueActivite.createMany({
    data: [
      ligne(compte.id, "avancement", "10", 1),
      ligne(compte.id, "avancement", "20", 2),
      ligne(collegue.id, "avancement", "30", 3),
      ligne(compte.id, "statut", "EN_COURS", 4),
      ligne(compte.id, "avancement", "40", 5),
      ligne(compte.id, "avancement", "50", 6),
    ],
  });

  const phrases = (await lireActiviteRecente(await profilDe(compte))).map((e) =>
    e.phrase.replace(/\u00A0/g, " "),
  );
  expect(phrases).toHaveLength(3);
  expect(phrases[0]).toContain(": 50 %. (4 changements)");
  expect(phrases[1]).not.toContain("changements)");
  expect(phrases[2]).toContain(": 30 %.");
});

it("lit au-delà du premier lot pour garder 5 entrées distinctes", async () => {
  const compte = await membre("transport");
  const { id } = await activite({ auteurId: compte.id });
  const ligne = (champ: string, seconde: number) => ({
    activiteId: id,
    auteurId: compte.id,
    champ,
    apres: "10",
    createdAt: new Date(Date.UTC(2027, 0, 1, 10, 0, seconde)),
  });
  const anciens = ["creation", "titre", "description", "priorite", "statut"];
  await db.historiqueActivite.createMany({
    data: [
      ...anciens.map((champ, rang) => ligne(champ, rang)),
      ...Array.from({ length: 90 }, (_, rang) => ligne("avancement", 100 + rang)),
    ],
  });

  const entrees = await lireActiviteRecente(await profilDe(compte));
  expect(entrees).toHaveLength(5);
  expect(entrees[0].phrase.replace(/\u00A0/g, " ")).toContain("(90 changements)");
});
