// La fiche face au vrai moteur : « Valider » n’est montré qu’à qui le serveur l’accordera,
// et les actions refusent sans l’aide de l’interface.
import {
  administrateur,
  engagement,
  entreprise,
  habiliteSponsoring,
  logoSponsor,
  pieceSponsor,
  sansCommission,
  seConnecter,
  versement,
  versementRecu,
  viderSponsors,
} from "../../server/sponsors/helpers";

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ReactElement } from "react";
import { prerender } from "react-dom/static";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PageEngagement from "@/app/admin/(espace)/sponsors/entreprises/[id]/engagement/page";
import { POST as envoyerLogo } from "@/app/admin/(espace)/sponsors/entreprises/[id]/logo-envoi/route";
import PageModifier from "@/app/admin/(espace)/sponsors/entreprises/[id]/modifier/page";
import PageFiche from "@/app/admin/(espace)/sponsors/entreprises/[id]/page";
import { ReserveSponsoring } from "@/components/admin/sponsors/acces";
import * as actions from "@/components/admin/sponsors/fiche/actions";
import { controleValidation, empreinteVersement } from "@/components/admin/sponsors/fiche/logique";
import { consommerTemoin } from "@/components/admin/temoin";
import { compteConnecte } from "@/server/auth/garde";
import { db } from "@/server/db";
import { ajouterJours, aujourdhui } from "@/server/projet/dates";
import { definirStockage, obtenirStockage } from "@/server/projet/stockage";
import {
  lireEngagementSponsor,
  saisirReceptionVersement,
  validerVersement,
} from "@/server/sponsors/actions/engagements";
import { retirerPieceSponsor } from "@/server/sponsors/actions/pieces";
import { ajouterPiece } from "@/server/sponsors/pieces";

vi.mock("next/headers", async () => (await import("../../server/sponsors/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  RedirectType: { push: "push", replace: "replace" },
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
  notFound: () => {
    throw new Error("INTROUVABLE");
  },
}));

const HIER = ajouterJours(aujourdhui(), -1);
const stockageInitial = obtenirStockage();
let dossier: string;

beforeEach(async () => {
  await viderSponsors();
  dossier = await mkdtemp(join(tmpdir(), "daloa-fiche-"));
  vi.stubEnv("STORAGE_DIR", dossier);
});
afterEach(async () => {
  definirStockage(stockageInitial);
  vi.unstubAllEnvs();
  await rm(dossier, { recursive: true, force: true });
});

const parametres = (id: string) => ({ params: Promise.resolve({ id }) });
const PDF = new TextEncoder().encode("%PDF-1.7\nContenu fictif.\n%%EOF\n");

async function preparer() {
  const auteur = await habiliteSponsoring({ nom: "Auteur Fictif" });
  const second = await habiliteSponsoring({ nom: "Second Fictif" });
  const tiers = await habiliteSponsoring({ nom: "Tiers Fictif" });
  const admin = await administrateur();
  const societe = await entreprise({ creeParId: auteur.id });
  await engagement({ entrepriseId: societe.id, montantPromisFcfa: 1000 });
  return { auteur, second, tiers, admin, societe };
}

function formulaire(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
  return donnees;
}

const lire = async (entrepriseId: string) => {
  const resultat = await lireEngagementSponsor(entrepriseId);
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat;
};

const saisir = (id: string, montantRecuFcfa = 400) =>
  saisirReceptionVersement({ id, montantRecuFcfa, dateReception: HIER, moyen: "VIREMENT" });
const joindre = (compteId: string, id: string) =>
  ajouterPiece(compteId, { type: "versement", id }, { nom: "recu-fictif.pdf", contenu: PDF });

/** Annonce laissée par une action, telle que la fiche l’affichera. */
async function annonce() {
  const compte = await compteConnecte();
  return (await consommerTemoin(compte!.acteur))?.fait;
}

async function html(element: ReactElement): Promise<string> {
  const { prelude } = await prerender(element);
  return new Response(prelude).text();
}
const rendre = async (id: string) => html(await PageFiche(parametres(id)));

describe("« Valider » suit exactement le moteur", () => {
  it("quel que soit le compte et ce qu’il a fait au versement", async () => {
    const { auteur, second, tiers, admin, societe } = await preparer();
    const comptes = [auteur, second, tiers, admin];
    const nouveau = async () => (await versement({ entrepriseId: societe.id })).id;

    const situations: Record<string, () => Promise<string>> = {
      attendu: nouveau,
      "reçu sans justificatif": async () => {
        const id = await nouveau();
        await seConnecter(auteur);
        await saisir(id);
        return id;
      },
      "reçu et justifié par l’auteur": async () => {
        const id = await nouveau();
        await seConnecter(auteur);
        await saisir(id);
        await joindre(auteur.id, id);
        return id;
      },
      "justifié par un autre": async () => {
        const id = await nouveau();
        await seConnecter(auteur);
        await saisir(id);
        await joindre(second.id, id);
        return id;
      },
      "pièce jointe puis retirée par un autre, remplacée par l’auteur": async () => {
        const id = await nouveau();
        await seConnecter(auteur);
        await saisir(id);
        const piece = await joindre(second.id, id);
        await seConnecter(second);
        await retirerPieceSponsor(piece.id);
        await joindre(auteur.id, id);
        return id;
      },
      "corrigé par deux comptes": async () => {
        const id = await nouveau();
        for (const compte of [auteur, second, tiers]) {
          await seConnecter(compte);
          await saisir(id);
        }
        await joindre(auteur.id, id);
        return id;
      },
      validé: async () => {
        const id = await nouveau();
        await seConnecter(auteur);
        await saisir(id);
        await joindre(auteur.id, id);
        await seConnecter(second);
        await validerVersement(id);
        return id;
      },
      annulé: async () => {
        const { id } = await versementRecu({
          entrepriseId: societe.id,
          recuSaisiParId: auteur.id,
          annuleLe: new Date(),
          annuleParId: admin.id,
          motifAnnulation: "Motif fictif",
        });
        await pieceSponsor({ versementId: id, auteurId: auteur.id });
        return id;
      },
    };

    const accords: string[] = [];
    for (const [nom, creer] of Object.entries(situations)) {
      for (const compte of comptes) {
        const id = await creer();
        await seConnecter(compte);
        const lu = (await lire(societe.id)).versements.find((v) => v.id === id)!;
        const montre = controleValidation(lu)?.possible ?? false;
        const { ok } = await validerVersement(id);
        expect(montre, `${nom}, ${compte.nom}`).toBe(ok);
        if (ok) accords.push(`${nom}, ${compte.nom}`);
      }
    }
    expect(accords).toEqual([
      "reçu et justifié par l’auteur, Second Fictif",
      "reçu et justifié par l’auteur, Tiers Fictif",
      `reçu et justifié par l’auteur, ${admin.nom}`,
      "justifié par un autre, Tiers Fictif",
      `justifié par un autre, ${admin.nom}`,
      "pièce jointe puis retirée par un autre, remplacée par l’auteur, Tiers Fictif",
      `pièce jointe puis retirée par un autre, remplacée par l’auteur, ${admin.nom}`,
      `corrigé par deux comptes, ${admin.nom}`,
    ]);
  }, 30_000);
});

describe("actions de la fiche", () => {
  it("mène un versement de l’échéancier à la validation par un second compte", async () => {
    const { auteur, second, societe } = await preparer();
    const fiche = `REDIRECTION /admin/sponsors/entreprises/${societe.id}`;
    const entrepriseId = societe.id;
    await seConnecter(auteur);
    await expect(
      actions.planifierUnVersement(
        {},
        formulaire({ entrepriseId, montantAttenduFcfa: "400", datePrevue: "2027-06-30" }),
      ),
    ).rejects.toThrow(fiche);
    const versementId = (await lire(entrepriseId)).versements[0].id;
    await expect(
      actions.saisirLaReception(
        {},
        formulaire({
          entrepriseId,
          versementId,
          montantRecuFcfa: "400",
          dateReception: HIER,
          moyen: "VIREMENT",
        }),
      ),
    ).rejects.toThrow(fiche);
    expect((await annonce())?.detail).toContain("Joignez maintenant le justificatif vous-même");
    await joindre(auteur.id, versementId);

    // L’auteur force l’action sans passer par un bouton.
    const empreinte = empreinteVersement((await lire(entrepriseId)).versements[0]);
    const envoi = () => formulaire({ entrepriseId, versementId, empreinte });
    await expect(actions.validerLeVersement({}, envoi())).rejects.toThrow(fiche);
    expect(await annonce()).toMatchObject({
      code: "sponsors-fiche.action-refusee",
      detail: expect.stringContaining("ne peut pas être validée par un compte qui l’a saisie"),
    });
    expect((await lire(entrepriseId)).totaux.encaisseFcfa).toBe(0);

    await seConnecter(second);
    await expect(actions.validerLeVersement({}, envoi())).rejects.toThrow(fiche);
    expect((await annonce())?.code).toBe("sponsors-fiche.versement-valide");
    expect((await lire(entrepriseId)).totaux).toMatchObject({ encaisseFcfa: 400, resteFcfa: 600 });
  });

  it("ne valide pas un versement modifié depuis son affichage", async () => {
    const { auteur, second, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    await seConnecter(auteur);
    await saisir(id, 400);
    await joindre(auteur.id, id);
    const lu = empreinteVersement((await lire(societe.id)).versements[0]);
    await saisir(id, 999);
    await seConnecter(second);
    await expect(
      actions.validerLeVersement(
        {},
        formulaire({ entrepriseId: societe.id, versementId: id, empreinte: lu }),
      ),
    ).rejects.toThrow("REDIRECTION");
    expect((await annonce())?.code).toBe("sponsors-fiche.versement-change");
    expect((await lire(societe.id)).versements[0].etat).toBe("A_VALIDER");
  });

  it("réserve l’annulation à un administrateur et exige un motif", async () => {
    const { auteur, admin, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    const envoi = (motif: string, empreinte: string) =>
      formulaire({ entrepriseId: societe.id, versementId: id, motif, empreinte });
    await seConnecter(auteur);
    const empreinte = empreinteVersement((await lire(societe.id)).versements[0]);
    await expect(actions.annulerLeVersement({}, envoi("Motif fictif", empreinte))).rejects.toThrow();
    expect((await annonce())?.type).toBe("erreur");

    await seConnecter(admin);
    const refus = await actions.annulerLeVersement({}, envoi("x", empreinte));
    expect(refus.erreurs?.motif).toBeDefined();
    expect((await lire(societe.id)).versements[0].etat).toBe("ATTENDU");
    await expect(actions.annulerLeVersement({}, envoi("Motif fictif", empreinte))).rejects.toThrow();
    expect((await annonce())?.code).toBe("sponsors-fiche.versement-annule");
    expect((await lire(societe.id)).versements[0]).toMatchObject({
      etat: "ANNULE",
      motifAnnulation: "Motif fictif",
    });
  });

  it("garde la référence à la bibliothèque quand la réception est corrigée", async () => {
    const { auteur, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    const { document } = await import("../../server/sponsors/helpers");
    const cite = await document({ auteurId: auteur.id });
    await db.versementSponsor.update({ where: { id }, data: { documentId: cite.id } });
    await seConnecter(auteur);
    await expect(
      actions.saisirLaReception(
        {},
        formulaire({
          entrepriseId: societe.id,
          versementId: id,
          montantRecuFcfa: "400",
          dateReception: HIER,
          moyen: "CHEQUE",
        }),
      ),
    ).rejects.toThrow("REDIRECTION");
    expect(await db.versementSponsor.findUnique({ where: { id } })).toMatchObject({
      montantRecuFcfa: 400,
      documentId: cite.id,
    });
  });

  it("n’envoie que les champs de la nature et du format choisis", async () => {
    const { auteur, societe } = await preparer();
    await seConnecter(auteur);
    await expect(
      actions.enregistrerEngagement(
        {},
        formulaire({
          entrepriseId: societe.id,
          format: "STAND_VILLAGE",
          libelleAutre: "x",
          nature: "EN_NATURE",
          montantPromisFcfa: "pas un montant",
          description: "Apport fictif",
          valeurEstimeeFcfa: "5000",
        }),
      ),
    ).rejects.toThrow("REDIRECTION");
    expect((await lire(societe.id)).engagement).toMatchObject({
      nature: "EN_NATURE",
      libelleAutre: null,
      montantPromisFcfa: null,
      valeurEstimeeFcfa: 5000,
    });
  });

  it("retire et remet l’affichage, jamais sur une valeur inconnue", async () => {
    const { auteur } = await preparer();
    const { id } = await entreprise({ creeParId: auteur.id, etape: "CONFIRME" });
    await logoSponsor({ entrepriseId: id });
    await seConnecter(auteur);
    const masquee = async () =>
      (await db.entreprise.findUniqueOrThrow({ where: { id } })).masqueeDuSite;
    const changer = (valeur: string) =>
      expect(
        actions.changerAffichage({}, formulaire({ entrepriseId: id, masquee: valeur })),
      ).rejects.toThrow("REDIRECTION");
    await changer("oui");
    expect(await masquee()).toBe(true);
    await annonce();
    await changer("");
    expect(await masquee()).toBe(true);
    expect((await annonce())?.type).toBe("erreur");
    await changer("non");
    expect(await masquee()).toBe(false);
    expect((await annonce())?.detail).toContain("de nouveau visible");
  });
});

describe("envoi du logo sans JavaScript", () => {
  const requete = (nom: string, contenu: Uint8Array | string, origine = "daloa.example.test") => {
    const corps = new FormData();
    corps.append("fichier", new File([contenu as BlobPart], nom));
    return new Request("https://daloa.example.test/admin/logo-envoi", {
      method: "POST",
      headers: { host: "daloa.example.test", origin: `https://${origine}` },
      body: corps,
    });
  };

  it("enregistre, refuse une autre origine ou un faux fichier, et revient à la fiche", async () => {
    const { auteur, societe } = await preparer();
    await seConnecter(auteur);
    const png = await sharp({
      create: { width: 40, height: 20, channels: 3, background: "#224466" },
    })
      .png()
      .toBuffer();
    const envoyer = (demande: Request) => envoyerLogo(demande, parametres(societe.id));
    const adresse = `/admin/sponsors/entreprises/${societe.id}`;

    const refuse = await envoyer(requete("logo.png", "faux contenu"));
    expect([refuse.status, refuse.headers.get("Location")]).toEqual([303, adresse]);
    expect((await annonce())?.code).toBe("sponsors-fiche.logo-refuse");

    await envoyer(requete("logo.png", png, "ailleurs.example.test"));
    expect((await annonce())?.type).toBe("erreur");
    expect(await db.logoSponsor.count()).toBe(0);

    const recu = await envoyer(requete("logo.png", png));
    expect([recu.status, recu.headers.get("Location")]).toEqual([303, adresse]);
    expect((await annonce())?.code).toBe("sponsors-fiche.logo-envoye");
    expect(await db.logoSponsor.count()).toBe(1);
  });
});

describe("pages", () => {
  it("ne lit rien pour un compte non habilité", async () => {
    const { societe } = await preparer();
    await seConnecter(await sansCommission());
    for (const page of [PageFiche, PageModifier, PageEngagement]) {
      // Même réponse, que l’entreprise existe ou non.
      for (const id of [societe.id, "inconnue"]) {
        expect((await page(parametres(id))).type).toBe(ReserveSponsoring);
      }
    }
  });

  it("mène une entreprise inconnue à la page introuvable", async () => {
    const { auteur } = await preparer();
    await seConnecter(auteur);
    for (const page of [PageFiche, PageModifier, PageEngagement]) {
      for (const id of ["inconnue", "../x"]) {
        await expect(page(parametres(id))).rejects.toThrow("INTROUVABLE");
      }
    }
  });

  it("montre à chacun ses commandes, un seul h1 et des identifiants uniques", async () => {
    const { auteur, second, admin, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    const { id: annule } = await versement({
      entrepriseId: societe.id,
      annuleLe: new Date(),
      annuleParId: admin.id,
      motifAnnulation: "Motif visible",
    });
    await seConnecter(auteur);
    await saisir(id);
    await joindre(auteur.id, id);

    const pourAuteur = await rendre(societe.id);
    expect(pourAuteur).not.toContain(`id="valider-${id}"`);
    expect(pourAuteur).toContain("Vous ne pouvez pas valider ce versement");
    expect(pourAuteur).not.toContain(`id="annuler-${id}"`);
    expect(pourAuteur).toContain("Motif visible");
    expect(pourAuteur).toContain(`id="versement-${annule}"`);

    await seConnecter(second);
    const pourSecond = await rendre(societe.id);
    expect(pourSecond).toContain(`id="valider-${id}"`);
    expect(pourSecond).toContain("attend votre validation");
    expect(pourAuteur).toContain("reste à valider");
    expect(pourSecond).toMatch(/Reçu 0\sFCFA sur 1/);
    expect(pourSecond).not.toContain(`id="annuler-${id}"`);

    await seConnecter(admin);
    const pourAdmin = await rendre(societe.id);
    expect(pourAdmin).toContain(`id="annuler-${id}"`);
    expect(pourAdmin).not.toContain(`id="annuler-${annule}"`);

    for (const page of [pourAuteur, pourSecond, pourAdmin]) {
      expect(page.match(/<h1/g)).toHaveLength(1);
      const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map(([, valeur]) => valeur);
      expect(ids.filter((valeur, rang) => ids.indexOf(valeur) !== rang)).toEqual([]);
      const ancres = [...page.matchAll(/href="#([^"]+)"/g)].map(([, valeur]) => valeur);
      expect(ancres.filter((ancre) => !ids.includes(ancre))).toEqual([]);
    }
  });

  it("rend les pages de modification avec les valeurs enregistrées", async () => {
    const { auteur, societe } = await preparer();
    await seConnecter(auteur);
    expect(await html(await PageModifier(parametres(societe.id)))).toContain(
      `value="${societe.raisonSociale}"`,
    );
    expect(await html(await PageEngagement(parametres(societe.id)))).toContain('value="1000"');
  });
});

