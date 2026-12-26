import { expect, it, vi } from "vitest";

import { lienNotification } from "@/components/admin/projet/notifications/affichage";

vi.mock("@/components/admin/projet/socle/CarteActivite", () => ({
  lienActivite: (id: string) => `/admin/projet/activites/${id}`,
}));

it("mène à l’activité ou au compte rendu, jamais à une dépense", () => {
  expect(lienNotification({ activiteId: "a", compteRenduId: null })?.href).toBe(
    "/admin/projet/activites/a",
  );
  expect(lienNotification({ activiteId: null, compteRenduId: "c" })?.href).toBe(
    "/admin/projet/reunions/c",
  );
  expect(lienNotification({ activiteId: null, compteRenduId: null })).toBeNull();
});
