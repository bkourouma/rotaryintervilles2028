// Une seule annonce à la fois : un nouvel envoi retire le succès précédent.
import { describe, expect, it, vi } from "vitest";

import { ecouterEnvois } from "@/components/admin/AnnonceFait";

describe("annonce de succès", () => {
  it("se retire au premier formulaire envoyé, tant qu’elle écoute", () => {
    const page = new EventTarget();
    const retirer = vi.fn();
    const cesser = ecouterEnvois(page, retirer);
    page.dispatchEvent(new Event("submit"));
    expect(retirer).toHaveBeenCalledTimes(1);
    cesser();
    page.dispatchEvent(new Event("submit"));
    expect(retirer).toHaveBeenCalledTimes(1);
  });
});
