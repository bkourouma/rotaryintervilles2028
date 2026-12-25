import { describe, expect, it } from "vitest";

import { decouperEnPlans } from "@/components/site/accueil/decouperEnPlans";

const lieux = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("découpage des lieux en plans", () => {
  it.each([
    [0, [0]],
    [3, [3]],
    [8, [8]],
    [9, [8, 1]],
    [17, [8, 8, 1]],
  ])("%i lieux : aucun perdu, ordre conservé", (nombre, tailles) => {
    const plans = decouperEnPlans(lieux(nombre));
    expect(plans.map((plan) => plan.length)).toEqual(tailles);
    expect(plans.flat()).toEqual(lieux(nombre));
  });
});
