import { describe, expect, it } from "vitest";

import * as modules from "@/components/ui/Rivage.formes";
import { avancer, avanceeVisee, interpoler } from "@/components/ui/Rivage.moteur";

interface DeuxEtats {
  retrait: string;
  plein: string;
}

// Toute valeur exportée ayant deux états, à n’importe quelle profondeur.
function recenser(valeur: unknown, nom: string): [string, DeuxEtats][] {
  if (typeof valeur !== "object" || valeur === null) return [];
  const { retrait, plein } = valeur as Partial<DeuxEtats>;
  if (typeof retrait === "string" && typeof plein === "string") {
    return [[nom, { retrait, plein }]];
  }
  return Object.entries(valeur).flatMap(([cle, contenu]) => recenser(contenu, `${nom}.${cle}`));
}

const toutes = recenser({ ...modules }, "Rivage.formes");
const commandes = (trace: string) => trace.match(/[a-df-z]/gi)?.join("");
const nombres = (trace: string) => trace.match(/-?\d+(?:\.\d+)?/g)?.length;

describe("tracés des rivages", () => {
  it("trouve des formes à vérifier", () => {
    expect(toutes.length).toBeGreaterThan(0);
  });

  it.each(toutes)("%s : les deux états ont la même structure", (_nom, forme) => {
    expect(commandes(forme.retrait)).toBe(commandes(forme.plein));
    expect(nombres(forme.retrait)).toBe(nombres(forme.plein));
    const tracer = interpoler(forme.retrait, forme.plein);
    expect(tracer(1)).toBe(forme.plein);
    expect(tracer(0)).toBe(forme.retrait);
  });
});

describe("interpolation", () => {
  it("donne l’état intermédiaire", () => {
    expect(interpoler("M0 0L10 -10", "M10 20L30 10")(0.5)).toBe("M5 10L20 0");
  });

  it("refuse deux tracés incompatibles", () => {
    expect(() => interpoler("M0 0L1 1", "M0 0")).toThrow(/incompatibles/);
  });
});

describe("mouvement du rivage", () => {
  it("vise 0 hors de l’écran et 1 au milieu", () => {
    expect(avanceeVisee(900, 1100, 844)).toBe(0);
    expect(avanceeVisee(300, 500, 844)).toBe(1);
    expect(avanceeVisee(-300, -10, 844)).toBe(0);
  });

  it("dépasse légèrement la cible, puis se pose en 0,4 s environ", () => {
    const rive = { avancee: 0, vitesse: 0 };
    let sommet = 0;
    for (let i = 0; i < 24; i += 1) {
      avancer(rive, 1, 1 / 60);
      sommet = Math.max(sommet, rive.avancee);
    }
    expect(sommet).toBeGreaterThan(1.02);
    expect(sommet).toBeLessThan(1.15);
    expect(Math.abs(rive.avancee - 1)).toBeLessThan(0.03);
  });

  it("signale qu’une rive posée ne bouge plus", () => {
    const rive = { avancee: 1, vitesse: 0 };
    expect(avancer(rive, 1, 1 / 60)).toBe(false);
    expect(avancer(rive, 0, 1 / 60)).toBe(true);
  });
});
