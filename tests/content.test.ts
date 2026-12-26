import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bureau, poles } from "@/content/comite";
import { COTISATION_CLUB_FCFA, MOYENS_PAIEMENT, formules } from "@/content/formules";
import { lienInscription, menuPiedDePage, menuPrincipal } from "@/content/navigation";
import { programme } from "@/content/programme";

const DOSSIER_CONTENT = fileURLToPath(new URL("../src/content", import.meta.url));
const DOSSIER_APP = fileURLToPath(new URL("../src/app", import.meta.url));

interface FichierLu {
  chemin: string;
  contenu: string;
}

// Lecture récursive de tous les fichiers d'un dossier (texte UTF-8).
function lireFichiers(dossier: string): FichierLu[] {
  const resultat: FichierLu[] = [];
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) {
      resultat.push(...lireFichiers(chemin));
    } else if (entree.isFile()) {
      resultat.push({ chemin, contenu: readFileSync(chemin, "utf8") });
    }
  }
  return resultat;
}

// Libellé des moyens de paiement décidé par le client.
const PHRASE_PAIEMENT =
  "Mobile Money (Orange Money, MTN, Moov, Wave) et carte bancaire, via une plateforme de paiement sécurisée";

// Liste blanche : les seuls montants en FCFA publiables.
const MONTANTS_PUBLICS = new Set([17000, 25000, 35000, 40000, 45000, 70000, 90000, 200000]);

// Montants d'un texte source qui ne sont pas dans la liste blanche. Sont contrôlés :
// les nombres suivis de « FCFA », les valeurs affectées à un champ « …Fcfa » ou « …FCFA »,
// et tout nombre d'au moins cinq chiffres.
function montantsNonPublics(texte: string): number[] {
  const source = texte.replace(/\\u00a0|\\u202f/gi, " ");
  const groupe = "\\d+(?:[ _.\\u00a0\\u202f]\\d{3})*";
  const valeur = (brut: string) => Number(brut.replace(/\D/g, ""));
  const extraire = (motif: RegExp) => [...source.matchAll(motif)].map((m) => valeur(m[1]));

  const montants = [
    ...extraire(new RegExp(`(${groupe})\\s*F\\s?CFA`, "gi")),
    ...extraire(new RegExp(`fcfa\\w*\\s*[:=]\\s*(${groupe})`, "gi")),
    ...extraire(new RegExp(`(${groupe})`, "g")).filter((montant) => montant >= 10000),
  ];
  return [...new Set(montants)].filter((montant) => !MONTANTS_PUBLICS.has(montant));
}

// Mots interdits dans src/content : pas de notion de quota ni de liste d’attente.
const MOTS_INTERDITS_CONTENU = ["quota", "liste d\u2019attente", "liste d'attente"];

function motsInterditsPresents(texte: string): string[] {
  const minuscules = texte.toLowerCase();
  return MOTS_INTERDITS_CONTENU.filter((mot) => minuscules.includes(mot));
}

// Chemins de page.tsx acceptés pour un href de navigation.
function pagesCandidates(href: string): string[] {
  const segments = href.split("/").filter((segment) => segment.length > 0);
  if (segments.length === 0) {
    return [join(DOSSIER_APP, "(site)", "page.tsx")];
  }
  return [
    join(DOSSIER_APP, "(site)", ...segments, "page.tsx"),
    join(DOSSIER_APP, ...segments, "page.tsx"),
  ];
}

describe("formules", () => {
  it("contient exactement 4 formules", () => {
    expect(formules).toHaveLength(4);
  });

  it("applique les tarifs par code", () => {
    expect(Object.fromEntries(formules.map((f) => [f.code, f.tarifFcfa]))).toEqual({
      PACK_GALA: 70000,
      PACK_DEJEUNERS: 40000,
      SIMPLE: 25000,
      ROTARACT: 25000,
    });
  });

  it("fixe la cotisation club à 200 000 FCFA", () => {
    expect(COTISATION_CLUB_FCFA).toBe(200000);
  });
});

describe("programme", () => {
  it("compte 5 jours dans l'ordre du mercredi au dimanche", () => {
    expect(programme.map((jour) => jour.code)).toEqual([
      "mercredi",
      "jeudi",
      "vendredi",
      "samedi",
      "dimanche",
    ]);
  });
});

describe("comité", () => {
  it("compte 4 pôles et 13 commissions", () => {
    expect(poles).toHaveLength(4);
    const nombreCommissions = poles.reduce((total, pole) => total + pole.commissions.length, 0);
    expect(nombreCommissions).toBe(13);
  });

  it("n'affiche aucun responsable (null) pour le bureau", () => {
    expect(bureau.length).toBeGreaterThan(0);
    for (const fonction of bureau) {
      expect(fonction.responsable, fonction.fonction).toBeNull();
    }
  });

  it("n'affiche aucun responsable (null) pour les commissions", () => {
    const commissions = poles.flatMap((pole) => pole.commissions);
    expect(commissions.length).toBeGreaterThan(0);
    for (const commission of commissions) {
      expect(commission.responsable, commission.nom).toBeNull();
    }
  });
});

describe("moyens de paiement", () => {
  it("reprend le libellé décidé", () => {
    expect(MOYENS_PAIEMENT).toBe(PHRASE_PAIEMENT);
  });
});

describe("montants publiés", () => {
  it("tout montant en FCFA de src/content appartient aux tarifs publics", () => {
    const fichiers = lireFichiers(DOSSIER_CONTENT);
    expect(fichiers.length).toBeGreaterThan(0);

    const fautes = fichiers.flatMap((fichier) =>
      montantsNonPublics(fichier.contenu).map((montant) => `${fichier.chemin} : ${montant}`),
    );
    expect(fautes).toEqual([]);
  });

  it("n'exprime aucun montant en millions ou en milliards", () => {
    const fautes = lireFichiers(DOSSIER_CONTENT)
      .filter((fichier) => /million|milliard/i.test(fichier.contenu))
      .map((fichier) => fichier.chemin);
    expect(fautes).toEqual([]);
  });

  it("la détection repère un montant hors liste, sous chaque écriture", () => {
    expect(montantsNonPublics("Forfait : 99\u202F999\u00A0FCFA")).toEqual([99999]);
    expect(montantsNonPublics("tarifFcfa: 5_000,")).toEqual([5000]);
    expect(montantsNonPublics("const total = 1_234_567;")).toEqual([1234567]);
    expect(montantsNonPublics("Montant : 12\\u202F345 FCFA")).toEqual([12345]);
  });

  it("la détection accepte les tarifs publics", () => {
    expect(montantsNonPublics("tarifFcfa: 70_000, // 200 000 FCFA")).toEqual([]);
  });
});

describe("aucune notion de quota ni de liste d’attente", () => {
  it("aucun fichier de src/content ne contient QUOTA ni liste d’attente", () => {
    const fichiers = lireFichiers(DOSSIER_CONTENT);
    expect(fichiers.length).toBeGreaterThan(0);

    const fautes = fichiers.flatMap((fichier) =>
      motsInterditsPresents(fichier.contenu).map((mot) => `${fichier.chemin} : ${mot}`),
    );
    expect(fautes).toEqual([]);
  });

  it("la détection repère QUOTA et liste d’attente en casse quelconque", () => {
    expect(motsInterditsPresents("Places : QUOTA de 150")).toEqual(["quota"]);
    expect(motsInterditsPresents("Liste d\u2019attente ouverte")).toEqual(["liste d\u2019attente"]);
    expect(motsInterditsPresents("Liste d'attente ouverte")).toEqual(["liste d'attente"]);
    expect(motsInterditsPresents("Inscription ouverte")).toEqual([]);
  });
});

describe("liens de navigation", () => {
  it("chaque href a une page.tsx correspondante dans src/app", () => {
    const hrefs = [...menuPrincipal, lienInscription, ...menuPiedDePage].map((lien) => lien.href);
    expect(hrefs.length).toBeGreaterThan(0);

    const sansPage = hrefs.filter(
      (href) => !pagesCandidates(href).some((chemin) => existsSync(chemin)),
    );
    expect(sansPage).toEqual([]);
  });

  it("la correspondance href -> page.tsx couvre « / » et les chemins imbriqués", () => {
    expect(pagesCandidates("/")).toEqual([join(DOSSIER_APP, "(site)", "page.tsx")]);
    expect(pagesCandidates("/inscription/club")).toEqual([
      join(DOSSIER_APP, "(site)", "inscription", "club", "page.tsx"),
      join(DOSSIER_APP, "inscription", "club", "page.tsx"),
    ]);
  });
});
