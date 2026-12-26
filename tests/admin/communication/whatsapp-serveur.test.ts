// L'écran et son action sur une base d'essai : la page est rendue telle que le serveur l'envoie,
// donc telle qu'elle est sans JavaScript.
import {
  administrateur,
  compte,
  habilite,
  responsable,
  seConnecter,
  seDeconnecter,
  viderCommunication,
} from "../../server/communication/helpers";

import { prerender } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PageEnvoiWhatsApp from "@/app/admin/(espace)/communication/[id]/whatsapp/page";
import { lireEcran } from "@/components/admin/communication/whatsapp/lecture";
import {
  soumettreEnvoye,
  soumettreInjoignable,
} from "@/components/admin/communication/whatsapp/soumissions";
import { desabonnerContact } from "@/server/communication/actions/desinscriptions";
import { annulerCampagne } from "@/server/communication/actions/envois";
import { lireCampagne } from "@/server/communication/actions/campagnes";
import { commandesFiche, compteurs } from "@/components/admin/communication/envois/affichage";
import { consommerTemoin } from "@/components/admin/temoin";
import { compteConnecte } from "@/server/auth/garde";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import { db } from "@/server/db";

import { campagneParLien, desabonner, personnes } from "./peuplerWhatsapp";

vi.mock("next/headers", async () =>
  (await import("../../server/communication/helpers")).enTetesSimules,
);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: (adresse: string) => {
    throw new Error(`redirection ${adresse}`);
  },
}));

beforeEach(async () => {
  await viderCommunication();
  vi.stubEnv("APP_URL", "https://site.example.test");
});
afterEach(() => vi.unstubAllEnvs());

async function page(id: string, parametres: Record<string, string> = {}): Promise<string> {
  const element = await PageEnvoiWhatsApp({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(parametres),
  });
  const { prelude } = await prerender(element);
  return (await new Response(prelude).text()).replace(/<!-- -->/g, "").replaceAll("&amp;", "&");
}

const adresse = (id: string, personne?: string) =>
  `/admin/communication/${id}/whatsapp${personne ? `?personne=${personne}` : ""}`;

async function marquer(champs: Record<string, string>) {
  const formulaire = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) formulaire.set(cle, valeur);
  return soumettreEnvoye({}, formulaire);
}

const statutDe = async (id: string) =>
  (await db.destinataireCampagne.findUniqueOrThrow({ where: { id } })).statut;

/** Campagne en cours de `n` personnes, avec un administrateur connecté. */
async function envoi(n: number, surcharges: Parameters<typeof campagneParLien>[1] = {}) {
  const auteur = await administrateur();
  await seConnecter(auteur);
  const { id } = await campagneParLien(auteur.id, surcharges);
  return { id, auteur, ids: await personnes(id, n) };
}

describe("une personne à la fois", () => {
  it("fixe la personne dans l’adresse avant de l’afficher", async () => {
    const { id, ids } = await envoi(3);
    await expect(page(id)).rejects.toThrow(`redirection ${adresse(id, ids[0])}`);
    // Inconnue, ou d’une autre campagne : même départ.
    await expect(page(id, { personne: "inconnue" })).rejects.toThrow(adresse(id, ids[0]));
  });

  it("rend un vrai lien vers WhatsApp, et le formulaire, sans JavaScript", async () => {
    const { id, ids } = await envoi(3);
    const html = await page(id, { personne: ids[1] });
    const liens = html.match(/<a [^>]*wa\.me[^>]*>/g);
    // Un seul lien préparé : celui de la personne affichée.
    expect(liens).toHaveLength(1);
    expect(liens![0]).toContain('target="_blank"');
    expect(liens![0]).toContain('rel="noopener noreferrer"');
    const href = new URL(/href="([^"]+)"/.exec(liens![0])![1]);
    expect(href.origin + href.pathname).toBe("https://wa.me/2250700000002");
    expect(href.searchParams.get("text")).toBe("Bonjour Prénom002 & bienvenue.");

    expect(html).toContain(`name="destinataireId" value="${ids[1]}"`);
    expect(html).toContain("Marquer comme envoyé");
    expect(html).toContain("0\u00A0message marqué comme envoyé sur\u00A03");
    expect(html.match(/<h1/g)).toHaveLength(1);
    const identifiants = [...html.matchAll(/ id="([^"]+)"/g)].map(([, valeur]) => valeur);
    expect(new Set(identifiants).size).toBe(identifiants.length);
    // Afficher n’a rien marqué.
    expect(await Promise.all(ids.map(statutDe))).toEqual(Array(3).fill("A_ENVOYER"));
  });

  it("ne met ni nom, ni numéro, ni message dans une adresse du site", async () => {
    const { id, ids } = await envoi(30);
    const html = await page(id, { personne: ids[0] });
    const internes = [...html.matchAll(/(?:href|action)="(\/[^"]*)"/g)].map(([, a]) => a);
    expect(internes.length).toBeGreaterThan(25);
    for (const interne of internes) expect(interne).not.toMatch(/Personne\W|07000|Bonjour|wa\.me/);
  });

  it("pagine une longue liste et l’ouvre sur la personne affichée", async () => {
    const { id, ids } = await envoi(230);
    const html = await page(id, { personne: ids[204] });
    expect(html.match(/<li>/g)).toHaveLength(25);
    expect(html).toContain("Page 9 sur 10");
    expect(html).toContain("230\u00A0personnes");
    expect(html).toContain(`personne=${ids[204]}&page=8#file`);
    expect(html.match(/wa\.me/g)).toHaveLength(1);
    expect(await page(id, { personne: ids[204], page: "1" })).toContain("Page 1 sur 10");
  });
});

describe("marquer comme envoyé", () => {
  it("marque la personne nommée et mène à la suivante de l’écran", async () => {
    const { id, ids, auteur } = await envoi(3);
    await expect(
      marquer({ campagneId: id, destinataireId: ids[1], suivante: ids[2] }),
    ).rejects.toThrow(`redirection ${adresse(id, ids[2])}`);
    expect(await Promise.all(ids.map(statutDe))).toEqual([
      "A_ENVOYER",
      "MARQUE_ENVOYE",
      "A_ENVOYER",
    ]);
    const ligne = await db.destinataireCampagne.findUniqueOrThrow({ where: { id: ids[1] } });
    expect(ligne.marqueParId).toBe(auteur.id);

    const html = await page(id, { personne: ids[2] });
    expect(html).toContain("Marqué comme envoyé");
    expect(html).toContain("Encore 2\u00A0messages à envoyer.");
    expect(html).toContain("1\u00A0message marqué comme envoyé sur\u00A03");
  });

  it("repart du début si la suivante a été traitée par un autre membre", async () => {
    const { id, ids } = await envoi(3);
    await db.destinataireCampagne.update({
      where: { id: ids[2] },
      data: { statut: "MARQUE_ENVOYE" },
    });
    await expect(
      marquer({ campagneId: id, destinataireId: ids[1], suivante: ids[2] }),
    ).rejects.toThrow(adresse(id, ids[0]));
  });

  it("au retour, montre la même personne même si un autre membre l’a marquée", async () => {
    const { id, ids } = await envoi(3);
    await db.destinataireCampagne.update({
      where: { id: ids[0] },
      data: { statut: "MARQUE_ENVOYE", envoyeLe: new Date() },
    });
    const html = await page(id, { personne: ids[0] });
    expect(html).toContain("Personne 001");
    expect(html).toContain("a déjà été marqué comme envoyé");
    expect(html).not.toContain("wa.me");
    expect(html).not.toContain('name="destinataireId"');
    expect(html).toContain(`href="${adresse(id, ids[1])}"`);
  });

  it("annonce la fin après la dernière personne", async () => {
    const { id, ids } = await envoi(1);
    await expect(marquer({ campagneId: id, destinataireId: ids[0] })).rejects.toThrow(
      `redirection ${adresse(id)}?marque=${ids[0]}`,
    );
    const html = (await page(id, { marque: ids[0] })).replace(/\s/g, " ");
    expect(html).toContain("Dernière personne marquée comme envoyée : Personne 001");
    expect(html).toContain("C’était le dernier message à envoyer.");
    expect(html).toContain("Envoi terminé");
  });

  it("dit qui vient d’être marqué, sans nom ni numéro dans l’adresse", async () => {
    const { id, ids } = await envoi(3);
    const adresseSuivante = await marquer({ campagneId: id, destinataireId: ids[0] }).catch(
      (redirection: Error) => redirection.message,
    );
    expect(adresseSuivante).toBe(
      `redirection ${adresse(id, ids[1])}&marque=${ids[0]}`,
    );
    const lire = () => page(id, { personne: ids[1], marque: ids[0] });
    const html = (await lire()).replace(/\s/g, " ");
    expect(html).toContain("Dernière personne marquée comme envoyée : Personne 001");
    expect(html).toContain("Encore 2 messages à envoyer.");
    // Sans témoin, une adresse seule n’annonce rien.
    expect((await lire()).replace(/\s/g, " ")).not.toContain("Encore 2 messages à envoyer.");
  });

  it("rend le refus du moteur au formulaire, sans rien marquer", async () => {
    const { id, ids } = await envoi(1);
    await db.campagne.update({ where: { id }, data: { statut: "ANNULEE" } });
    await db.destinataireCampagne.update({ where: { id: ids[0] }, data: { statut: "ANNULE" } });
    await expect(marquer({ campagneId: id, destinataireId: ids[0] })).resolves.toMatchObject({
      erreurs: { _global: [MESSAGES_CAMPAGNE.NON_A_ENVOYER] },
    });

    const autre = await envoi(1);
    await seConnecter(await compte());
    await expect(
      marquer({ campagneId: autre.id, destinataireId: autre.ids[0] }),
    ).resolves.toHaveProperty("erreurs");
    expect(await statutDe(autre.ids[0])).toBe("A_ENVOYER");
  });
});

describe("personne écartée depuis le lancement", () => {
  it("affiche le message du moteur et sort la ligne de la file", async () => {
    const { id, ids } = await envoi(3, { categorie: "INFORMATION" });
    await desabonner("+2250700000002");
    const html = await page(id, { personne: ids[1] });
    expect(html).toContain(MESSAGES_CAMPAGNE.DESABONNE.replace(/'/g, "’").replace(" :", "\u00A0:"));
    expect(html).not.toContain("wa.me");
    expect(html).not.toContain('name="destinataireId"');
    expect(html).toContain(`href="${adresse(id, ids[2])}"`);
    expect(html).toContain("2\u00A0personnes");
    expect(await statutDe(ids[1])).toBe("ECARTE");
    // Rechargée, la page dit la même chose.
    const ecran = await lireEcran(id, ids[1]);
    expect(ecran).toMatchObject({ courante: { message: MESSAGES_CAMPAGNE.DESABONNE } });
  });

  it("de même pour un compte désactivé et un paiement plus attendu", async () => {
    const { id } = await envoi(0, { corps: "Reste {{montantDu}}." });
    const inactif = await compte({ actif: false });
    const [premier] = await personnes(id, 1, { source: `compte:${inactif.id}` });
    const variables = { reference: "DAL-DISPARU", montantDu: "1 000 FCFA" };
    const [second] = await personnes(id, 1, { variables }, 2);
    expect(await lireEcran(id, premier)).toMatchObject({
      courante: { etat: "sortie", message: MESSAGES_CAMPAGNE.COMPTE_DESACTIVE },
      suivante: second,
    });
    // La dernière de la file : l’envoi se termine, et le message reste affiché.
    const html = await page(id, { personne: second });
    expect(html).toContain("plus en attente");
    expect(html).toContain("Il n’y a plus de message à envoyer.");
    expect(await db.campagne.findUniqueOrThrow({ where: { id } })).toMatchObject({
      statut: "TERMINEE",
    });
  });

  it("ne bloque pas la file sur un lien impossible à préparer", async () => {
    // Seul le lien de désabonnement, qui dépend de la configuration, laisse la ligne en file.
    const { id, ids } = await envoi(2, { corps: "Bonjour. {{lienDesabonnement}}" });
    vi.stubEnv("APP_URL", "");
    const html = await page(id, { personne: ids[0] });
    expect(html).toContain("Lien non préparé");
    expect(html).toContain("Réessayer");
    expect(html).toContain(`href="${adresse(id, ids[1])}"`);
    expect(await statutDe(ids[0])).toBe("A_ENVOYER");
  });
});

describe("écran relu au retour", () => {
  it("ne rend plus de lien après une annulation", async () => {
    const { id, ids } = await envoi(2);
    expect(await lireEcran(id, ids[0])).toMatchObject({ courante: { etat: "prete" } });
    expect(await annulerCampagne({ campagneId: id })).toMatchObject({ ok: true });
    expect(await lireEcran(id, ids[0])).toMatchObject({ vue: "fermee" });
    expect(await page(id, { personne: ids[0] })).not.toContain("wa.me");
  });

  it("ne rend plus de lien à une personne désabonnée depuis", async () => {
    const { id, ids } = await envoi(2, { categorie: "INFORMATION" });
    const ligne = await db.destinataireCampagne.findUniqueOrThrow({ where: { id: ids[0] } });
    expect(await lireEcran(id, ids[0])).toMatchObject({ courante: { etat: "prete" } });
    expect(await desabonnerContact({ contact: ligne.telephone! })).toMatchObject({ ok: true });
    expect(await lireEcran(id, ids[0])).toMatchObject({
      vue: "file",
      courante: { etat: "sortie", ligne: { statut: "ECARTE" } },
    });
  });
});

describe("états et droits", () => {
  it.each([
    ["BROUILLON", {}, "Message pas encore lancé"],
    ["PLANIFIEE", { planifieeLe: new Date("2027-04-01T08:00:00Z") }, "Envoi planifié"],
    ["ANNULEE", {}, "Envoi annulé"],
    ["TERMINEE", {}, "Envoi terminé"],
    ["EN_COURS", { modeWhatsApp: "API" }, "Pas d’envoi par lien"],
    ["EN_COURS", { canal: "EMAIL", modeWhatsApp: null }, "Pas d’envoi par lien"],
  ] as const)("%s %o", async (statut, surcharges, titre) => {
    const { id } = await envoi(1, { statut, ...surcharges });
    const html = await page(id);
    expect(html).toContain(titre);
    expect(html).toContain(`href="/admin/communication/${id}"`);
    expect(html).not.toContain("wa.me");
    expect(html).not.toContain("Personne 001");
  });

  it("ouvre la file à un habilité et au responsable de la commission visée", async () => {
    const { id, ids } = await envoi(1);
    await seConnecter(await habilite());
    expect(await page(id, { personne: ids[0] })).toContain("wa.me");

    const comite = await envoi(1, {
      typeCible: "COMITE",
      commission: "transport",
      filtres: { type: "COMITE", selection: "COMMISSION", commission: "transport" },
    });
    await seConnecter(await responsable("transport"));
    expect(await page(comite.id, { personne: comite.ids[0] })).toContain("wa.me");
  });

  it("ferme la page, sans nom ni numéro, à qui ne gère pas la campagne", async () => {
    const auteur = await compte();
    const { id, ids } = await envoi(1, {
      auteurId: auteur.id,
      typeCible: "COMITE",
      filtres: { type: "COMITE", selection: "TOUS" },
    });
    // Un simple membre voit cette campagne ; son auteur, sans droit d’envoi, aussi.
    for (const membre of [await compte(), auteur]) {
      await seConnecter(membre);
      const html = await page(id, { personne: ids[0] });
      expect(html).toContain("Page réservée");
      expect(html).not.toMatch(/Personne 001|wa\.me|07 00/);
    }
  });

  it("ne distingue pas une campagne invisible d’une absente", async () => {
    const { id } = await envoi(1);
    await seConnecter(await compte());
    for (const demande of [id, "absente", "mal formé !"]) {
      expect(await page(demande)).toContain("Envoi introuvable");
    }
  });

  it("exige une session", async () => {
    const { id } = await envoi(1);
    seDeconnecter();
    await expect(page(id)).rejects.toThrow("redirection /admin/connexion");
  });
});

describe("numéro injoignable", () => {
  const signaler = (campagneId: string, destinataireId: string) => {
    const formulaire = new FormData();
    formulaire.set("campagneId", campagneId);
    formulaire.set("destinataireId", destinataireId);
    return soumettreInjoignable({}, formulaire);
  };

  it("propose le signalement sous le lien, en deux temps, sans JavaScript", async () => {
    const { id, ids } = await envoi(2);
    const html = await page(id, { personne: ids[0] });
    expect(html).toMatch(/<summary[^>]*id="injoignable"/);
    expect(html.indexOf("wa.me")).toBeLessThan(html.indexOf('id="injoignable"'));
    expect(html).toContain("Oui, il est injoignable");
    expect(html).not.toContain("Numéro absent de WhatsApp");
  });

  it("retire la personne, mène à la suivante et termine l’envoi, sans reprise", async () => {
    const { id, ids } = await envoi(2);
    await expect(signaler(id, ids[0])).rejects.toThrow(`redirection ${adresse(id, ids[1])}`);
    expect(await statutDe(ids[0])).toBe("ECHEC");
    const ligne = await page(id, { personne: ids[0] });
    expect(ligne).toContain("Numéro injoignable sur WhatsApp");
    expect(ligne).not.toContain("Échec");

    await expect(marquer({ campagneId: id, destinataireId: ids[1] })).rejects.toThrow(
      "redirection",
    );
    const campagne = await db.campagne.findUniqueOrThrow({ where: { id } });
    expect(campagne.statut).toBe("TERMINEE");
    expect(await page(id)).toContain("1\u00A0numéro injoignable sur WhatsApp.");
    const lue = await lireCampagne(id);
    if (!lue.ok) throw new Error("illisible");
    expect(commandesFiche(lue.campagne).reprise).toBeNull();
    expect(compteurs(lue.campagne).map(({ libelle }) => libelle)).not.toContain("Échecs");
  });

  it("dit qu’un autre membre a marqué avant, sur les deux boutons", async () => {
    const { id, ids } = await envoi(2);
    await expect(marquer({ campagneId: id, destinataireId: ids[0] })).rejects.toThrow(
      "redirection",
    );
    await seConnecter(await administrateur());
    for (const geste of [
      () => marquer({ campagneId: id, destinataireId: ids[0] }),
      () => signaler(id, ids[0]),
    ]) {
      await expect(geste()).rejects.toThrow(`redirection ${adresse(id, ids[0])}`);
      const annonce = await consommerTemoin((await compteConnecte())!.acteur);
      expect(annonce?.fait.detail).toBe(MESSAGES_CAMPAGNE.DEJA_MARQUE_ENVOYE);
    }
    expect(await statutDe(ids[0])).toBe("MARQUE_ENVOYE");
  });

  it("ne le propose pas à qui gère l’envoi sans en être l’auteur ni être habilité", async () => {
    const auteur = await administrateur();
    const chef = await responsable("communication-marketing");
    const { id } = await campagneParLien(auteur.id, {
      typeCible: "COMITE",
      commission: "communication-marketing",
      filtres: { type: "COMITE", selection: "COMMISSION", commission: "communication-marketing" },
    });
    const ids = await personnes(id, 1);
    await seConnecter(chef);
    const html = await page(id, { personne: ids[0] });
    expect(html).toContain("wa.me");
    expect(html).not.toContain('id="injoignable"');
  });
});
