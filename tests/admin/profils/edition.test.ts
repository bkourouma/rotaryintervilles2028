// Affichage, lecture du formulaire, avertissements, actions et relais de l’édition d’un profil.
// Moteur, session et Next sont simulés : aucune base, aucun serveur.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FicheProfil } from "@/server/profils/lectures";
import { profilSchema } from "@/server/profils/validation";

const moteur = vi.hoisted(() => ({
  lireMonProfil: vi.fn(),
  lireProfilMembre: vi.fn(),
  modifierMonProfil: vi.fn(),
  modifierProfilMembre: vi.fn(),
  retirerMaPhoto: vi.fn(),
  retirerPhotoMembre: vi.fn(),
  recevoirPhoto: vi.fn(),
  poserTemoin: vi.fn(),
}));

vi.mock("@/server/profils/actions/profils", () => moteur);
vi.mock("@/server/profils/routes", () => ({ recevoirPhoto: moteur.recevoirPhoto }));
vi.mock("@/server/auth/garde", () => ({ compteConnecte: async () => ({ acteur: "moi" }) }));
vi.mock("@/server/auth/session", () => ({ nomCookie: (nom: string) => nom }));
vi.mock("@/components/admin/temoin", () => ({ poserTemoin: moteur.poserTemoin }));

class Redirection extends Error {
  constructor(readonly adresse: string) {
    super(adresse);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Redirection(adresse);
  },
  RedirectType: { replace: "replace" },
}));

import {
  confirmerPhoto,
  enregistrerProfil,
  retirerPhoto,
} from "@/components/admin/profils/edition/actions";
import {
  avertissementEnregistrement,
  avertissementPhoto,
  carteApercu,
  CHAMPS_PROFIL,
  completude,
  compteurBiographie,
  etatPublication,
  lireFormulaire,
  refusPhoto,
  valeursDeFiche,
} from "@/components/admin/profils/edition/affichage";
import { ApercuCarte, MentionPublic } from "@/components/admin/profils/edition/EditionProfil";
import { relayerPhoto } from "@/components/admin/profils/edition/relais";

const BIO = "Biographie fictive pour les essais. ".repeat(3).trim();

function fiche(autres: Partial<FicheProfil> = {}): FicheProfil {
  return {
    compteId: "c1",
    nomCompte: "Compte Fictif",
    actif: true,
    civilite: "MADAME",
    nom: "Essai",
    prenoms: "Zoé",
    fonctionComite: "Membre fictif",
    clubRotary: "Club Fictif",
    fonctionClub: "FonctionClubTemoin",
    classification: "ClassificationTemoin",
    ville: "VilleTemoin",
    biographie: BIO,
    anneeEntreeRotary: 2012,
    distinctions: "DistinctionTemoin",
    ordreAffichage: 3,
    telephone: "+2250700000001",
    emailContact: "contact@example.test",
    whatsapp: "+2250700000002",
    photoId: "a".repeat(32),
    commissions: [],
    complet: true,
    manques: [],
    masque: false,
    public: true,
    ...autres,
  };
}

const sansPhoto = { photoId: null, complet: false, public: false, manques: ["photo" as const] };

const formulaire = (saisies: Record<string, string>) => {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(saisies)) donnees.set(cle, valeur);
  return donnees;
};

async function redirection(appel: Promise<unknown>) {
  try {
    await appel;
  } catch (erreur) {
    if (erreur instanceof Redirection) return erreur.adresse;
    throw erreur;
  }
  throw new Error("Aucune redirection.");
}

beforeEach(() => {
  vi.resetAllMocks();
  moteur.lireMonProfil.mockResolvedValue({ ok: true, profil: fiche() });
  moteur.lireProfilMembre.mockResolvedValue({ ok: true, profil: fiche({ compteId: "c2" }) });
});

describe("complétude et état", () => {
  it("compte les éléments présents et nomme ceux qui manquent", () => {
    expect(completude(["photo", "biographie"])).toEqual({
      faits: 3,
      total: 5,
      manques: ["Photo", "Biographie (au moins 80 caractères)"],
    });
  });

  it("dit un seul état", () => {
    expect(etatPublication(fiche())).toBe("public");
    expect(etatPublication(fiche({ public: false, masque: true }))).toBe("masque");
    expect(etatPublication(fiche({ public: false, actif: false }))).toBe("desactive");
    expect(etatPublication(fiche({ public: false, complet: false }))).toBe("incomplet");
  });

  it("compte la biographie comme le serveur", () => {
    expect(compteurBiographie("  <b>abc</b>  ")).toBe("3 / 1200 caractères. Encore 77 au moins.");
    expect(compteurBiographie("x".repeat(1201))).toBe("1201 / 1200 caractères. 1 de trop.");
  });
});

describe("carte publique", () => {
  it("ne reprend que photo, nom, fonction, club et biographie", () => {
    expect(carteApercu(fiche())).toEqual({
      photoId: "a".repeat(32),
      nom: "Zoé Essai",
      fonction: "Membre fictif",
      club: "Club Fictif",
      biographie: BIO,
    });
    const html = renderToStaticMarkup(createElement(ApercuCarte, { fiche: fiche() }));
    for (const attendu of ["Zoé Essai", "Membre fictif", "Club Fictif", BIO]) {
      expect(html).toContain(attendu);
    }
    for (const interdit of [
      "Madame",
      "Temoin",
      "2012",
      "0700000",
      "contact@example.test",
    ]) {
      expect(html).not.toContain(interdit);
    }
  });

  it("annonce en permanence ce qui est public et ce qui ne l’est jamais", () => {
    const html = renderToStaticMarkup(createElement(MentionPublic));
    expect(html).toContain("photo, nom, fonction, club et biographie");
    expect(html).toMatch(/Jamais publics.*téléphone.*WhatsApp/);
  });
});

describe("avertissements de première publication", () => {
  const prive = fiche({ public: false, complet: false, biographie: null });

  it("prévient quand la saisie rend le profil public", () => {
    expect(avertissementEnregistrement(prive, valeursDeFiche(fiche()))?.titre).toBe(
      "Cet enregistrement rend le profil public",
    );
  });

  it("reste conditionnel tant qu’il manque un élément (rendu sans JavaScript)", () => {
    const avis = avertissementEnregistrement(prive, valeursDeFiche(prive));
    expect(avis?.titre).toBe("Un profil complet est aussitôt public");
    expect(avis?.texte).toContain("Il manque encore : biographie");
  });

  it("prévient du retrait, et se tait quand rien ne change ou ne peut changer", () => {
    expect(avertissementEnregistrement(fiche(), valeursDeFiche(fiche()))).toBeNull();
    expect(
      avertissementEnregistrement(fiche(), { ...valeursDeFiche(fiche()), biographie: "" })?.titre,
    ).toBe("Cet enregistrement retire le profil du site");
    const complet = valeursDeFiche(fiche());
    for (const autres of [{ masque: true }, { actif: false }, { photoId: null }]) {
      expect(avertissementEnregistrement({ ...prive, ...autres }, complet)).toBeNull();
    }
  });

  it("prévient avant l’envoi quand seule la photo manque", () => {
    expect(avertissementPhoto(fiche(sansPhoto))?.titre).toBe(
      "Envoyer cette photo rend le profil public",
    );
    expect(avertissementPhoto(fiche({ ...sansPhoto, masque: true }))).toBeNull();
    expect(avertissementPhoto(fiche({ ...sansPhoto, manques: ["nom", "photo"] }))).toBeNull();
    expect(avertissementPhoto(fiche())).toBeNull();
  });
});

describe("lecture du formulaire", () => {
  it("envoie les champs présents, vides compris, et rien d’autre", () => {
    expect(
      lireFormulaire(formulaire({ nom: "Essai", ville: "", retour: "/admin", intrus: "x" })),
    ).toEqual({ nom: "Essai", ville: "" });
  });

  it("rend chaque champ de la fiche en texte", () => {
    const valeurs = valeursDeFiche(fiche({ ville: null }));
    expect(Object.keys(valeurs)).toEqual([...CHAMPS_PROFIL]);
    expect(valeurs.ville).toBe("");
    expect(valeurs.anneeEntreeRotary).toBe("2012");
  });

  it("renvoyer la fiche telle qu’affichée ne change aucune valeur", () => {
    const origine = fiche();
    const lu = profilSchema.parse(valeursDeFiche(origine));
    for (const champ of CHAMPS_PROFIL) expect(lu[champ]).toBe(origine[champ]);
  });

  it("refuse une photo d’un mauvais type ou trop lourde", () => {
    const photo = { name: "p.jpg", type: "image/jpeg", size: 1000 };
    expect(refusPhoto(photo)).toBeNull();
    expect(refusPhoto({ ...photo, name: "p.heic", type: "" })).toContain("HEIC");
    expect(refusPhoto({ ...photo, type: "application/pdf" })).toContain("JPEG, PNG ou WebP");
    expect(refusPhoto({ ...photo, size: 8 * 1024 * 1024 + 1 })).toContain("8 Mo");
  });
});

describe("actions", () => {
  it("enregistre le sien sans identifiant, puis revient à « Mon profil »", async () => {
    moteur.modifierMonProfil.mockResolvedValue({ ok: true });
    const adresse = await redirection(
      enregistrerProfil({}, formulaire({ retour: "/admin/mon-profil", nom: "Essai", ville: "" })),
    );
    expect(adresse).toBe("/admin/mon-profil");
    expect(moteur.modifierMonProfil).toHaveBeenCalledWith({ nom: "Essai", ville: "" });
    expect(moteur.modifierProfilMembre).not.toHaveBeenCalled();
    expect(moteur.poserTemoin.mock.calls[0][1].code).toBe("profil-edition.enregistre-public");
  });

  it("corrige le profil désigné", async () => {
    moteur.modifierProfilMembre.mockResolvedValue({ ok: true });
    await redirection(
      enregistrerProfil(
        {},
        formulaire({ retour: "/admin/annuaire/profils/c2", compteId: "c2", nom: "Essai" }),
      ),
    );
    expect(moteur.modifierProfilMembre).toHaveBeenCalledWith({ compteId: "c2", nom: "Essai" });
  });

  it("garde toutes les saisies après un refus", async () => {
    moteur.modifierMonProfil.mockResolvedValue({
      ok: false,
      erreurs: { biographie: ["Refus fictif."] },
    });
    const etat = await enregistrerProfil(
      {},
      formulaire({ biographie: "Saisie", ville: "Ville", telephone: "1" }),
    );
    expect(etat.erreurs).toEqual({ biographie: ["Refus fictif."] });
    expect(etat.valeurs).toEqual({ biographie: "Saisie", ville: "Ville", telephone: "1" });
    expect(moteur.poserTemoin).not.toHaveBeenCalled();
  });

  it("retire la bonne photo", async () => {
    moteur.retirerPhotoMembre.mockResolvedValue({ ok: true });
    await redirection(
      retirerPhoto({}, formulaire({ compteId: "c2", retour: "/admin/annuaire/profils/c2" })),
    );
    expect(moteur.retirerPhotoMembre).toHaveBeenCalledWith("c2");
    expect(moteur.retirerMaPhoto).not.toHaveBeenCalled();
  });

  it("n’annonce une photo que si elle est en place", async () => {
    await confirmerPhoto(undefined, "autre");
    expect(moteur.poserTemoin).not.toHaveBeenCalled();
    expect(await redirection(confirmerPhoto(undefined, "a".repeat(32)))).toBe("/admin/mon-profil");
  });
});

describe("envoi sans JavaScript", () => {
  const demande = (suite = "") =>
    new Request(`http://localhost/admin/mon-profil/photo${suite}`, { method: "POST" });

  it("revient à la page du compte visé avec une annonce", async () => {
    moteur.recevoirPhoto.mockResolvedValue(
      Response.json({ ok: true, photoId: "p" }, { status: 201 }),
    );
    const reponse = await relayerPhoto(demande("?compteId=c2"));
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("Location")).toBe("/admin/annuaire/profils/c2");
    expect(moteur.poserTemoin.mock.calls[0][1].code).toBe("profil-edition.photo-public");
  });

  it("reprend le refus du serveur", async () => {
    moteur.recevoirPhoto.mockResolvedValue(
      Response.json({ ok: false, erreurs: { fichier: ["Image d'essai refusée."] } }, { status: 400 }),
    );
    const reponse = await relayerPhoto(demande());
    expect(reponse.headers.get("Location")).toBe("/admin/mon-profil");
    expect(moteur.poserTemoin.mock.calls[0][1].detail).toBe("Image d’essai refusée.");
  });

  it("renvoie à la connexion sans session", async () => {
    moteur.recevoirPhoto.mockResolvedValue(Response.json({ ok: false }, { status: 401 }));
    expect((await relayerPhoto(demande())).headers.get("Location")).toContain("/admin/connexion");
  });
});

describe("numéros pré-remplis", () => {
  it("les groupe comme ailleurs, et le serveur retrouve exactement le numéro enregistré", () => {
    for (const numero of [
      "+2250700000021",
      "+33600000000",
      "+33102030405",
      "+14165550100",
      "+22670000000",
      "+447700900123",
      "+351912345678",
    ]) {
      const valeurs = valeursDeFiche(fiche({ telephone: numero, whatsapp: numero }));
      expect(valeurs.telephone).toContain(" ");
      expect(valeurs.telephone).not.toContain("\u00A0");
      const lu = profilSchema.parse(valeurs);
      expect([lu.telephone, lu.whatsapp]).toEqual([numero, numero]);
    }
  });
});

describe("profil masqué", () => {
  it("dit sous l’aperçu que la carte n’est pas affichée", () => {
    const apercu = (masque: boolean) =>
      renderToStaticMarkup(createElement(ApercuCarte, { fiche: fiche({ masque }) })).replace(
        /\s/g,
        " ",
      );
    expect(apercu(true)).toContain("Profil masqué : cette carte n’est pas affichée sur le site.");
    expect(apercu(false)).not.toContain("Profil masqué");
  });
});
