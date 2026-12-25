import {
  activite,
  administrateur,
  commentaire,
  membre,
  sansCommission,
  seConnecter,
  viderProjet,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import {
  ajouterCommentaire,
  lireCommentaires,
  listerComptesMentionnables,
  modifierCommentaire,
  supprimerCommentaire,
} from "@/server/projet/actions/commentaires";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);

const mentions = (compteId: string) =>
  db.notification.count({ where: { compteId, type: "MENTION" } });

async function decor() {
  const [auteur, collegue, autre] = [
    await membre("transport"),
    await membre("transport"),
    await membre("transport"),
  ];
  const { id: activiteId } = await activite({ auteurId: auteur.id });
  return { auteur, collegue, autre, activiteId };
}

describe("commentaires et mentions", () => {
  it("ajoute, prévient les mentionnés une seule fois, modifie et lit", async () => {
    const { auteur, collegue, autre, activiteId } = await decor();
    await seConnecter(auteur);
    const ajoute = await ajouterCommentaire({
      activiteId,
      texte: "Premier jet",
      mentionIds: [collegue.id, auteur.id],
    });
    if (!ajoute.ok) throw new Error("ajout refusé");
    expect(await mentions(collegue.id)).toBe(1);
    expect(await mentions(auteur.id)).toBe(0);

    await modifierCommentaire({
      id: ajoute.id,
      texte: "Version revue",
      mentionIds: [collegue.id, autre.id],
    });
    expect(await mentions(collegue.id)).toBe(1);
    expect(await mentions(autre.id)).toBe(1);

    await expect(lireCommentaires(activiteId)).resolves.toMatchObject({
      ok: true,
      peutCommenter: true,
      commentaires: [
        {
          texte: "Version revue",
          auteur: { id: auteur.id },
          modifieLe: expect.any(Date),
          peutModifier: true,
        },
      ],
    });
  });

  it("ne renvoie plus jamais un texte supprimé, gardé en base", async () => {
    const { auteur, activiteId } = await decor();
    const { id } = await commentaire({ activiteId, auteurId: auteur.id, texte: "Secret fictif" });
    await seConnecter(await administrateur());
    await expect(supprimerCommentaire(id)).resolves.toEqual({ ok: true });

    const lecture = await lireCommentaires(activiteId);
    expect(lecture).toMatchObject({ ok: true, commentaires: [] });
    expect(JSON.stringify(lecture)).not.toContain("Secret fictif");
    await seConnecter(auteur);
    await expect(modifierCommentaire({ id, texte: "Retour" })).resolves.toEqual(
      await modifierCommentaire({ id: "inconnu", texte: "Retour" }),
    );
    expect((await db.commentaireActivite.findUniqueOrThrow({ where: { id } })).texte).toBe(
      "Secret fictif",
    );
  });

  it("refuse de mentionner un compte qui ne voit pas l'activité", async () => {
    const { auteur, collegue, activiteId } = await decor();
    const etranger = await sansCommission();
    await seConnecter(auteur);
    await expect(
      ajouterCommentaire({ activiteId, texte: "Bonjour", mentionIds: [etranger.id] }),
    ).resolves.toMatchObject({ ok: false, erreurs: { mentionIds: expect.any(Array) } });
    expect(await db.commentaireActivite.count()).toBe(0);

    const liste = await listerComptesMentionnables(activiteId);
    const ids = liste.ok ? liste.comptes.map((c) => c.id) : [];
    expect(ids).toContain(collegue.id);
    expect(ids).not.toContain(etranger.id);
  });

  it("refuse sans session, hors commission et sur le commentaire d'autrui", async () => {
    const { auteur, collegue, activiteId } = await decor();
    const { id } = await commentaire({ activiteId, auteurId: auteur.id });
    await expect(ajouterCommentaire({ activiteId, texte: "Non" })).resolves.toMatchObject({
      ok: false,
    });
    await expect(lireCommentaires(activiteId)).resolves.toMatchObject({ ok: false });
    await expect(supprimerCommentaire(id)).resolves.toMatchObject({ ok: false });

    await seConnecter(collegue);
    const refus = { ok: false, erreurs: { _global: [DROITS_INSUFFISANTS] } };
    await expect(modifierCommentaire({ id, texte: "Détourné" })).resolves.toEqual(refus);
    await expect(supprimerCommentaire(id)).resolves.toEqual(refus);

    await seConnecter(await sansCommission());
    for (const resultat of [
      await ajouterCommentaire({ activiteId, texte: "Non" }),
      await lireCommentaires(activiteId),
      await listerComptesMentionnables(activiteId),
      await supprimerCommentaire(id),
    ]) {
      expect(resultat.ok).toBe(false);
    }
    expect(await db.commentaireActivite.count({ where: { supprimeLe: null } })).toBe(1);
  });
});
