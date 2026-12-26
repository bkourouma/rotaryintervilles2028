import { describe, expect, it } from "vitest";

import {
  aValiderParMoi,
  avertissementConfirmation,
  consequenceLogo,
  consignesReception,
  controleValidation,
  empreinteVersement,
  estIdentifiant,
  etatAffichage,
  libelleVersement,
  lignesTotaux,
  montantAffiche,
  optionsPorteur,
  phraseRecu,
  trierVersements,
  refusLogo,
  siteSur,
  versementsOuverts,
} from "@/components/admin/sponsors/fiche/logique";
import { ETAPES_SPONSOR } from "@/server/sponsors/constantes";
import type { VersementLu } from "@/server/sponsors/engagements";
import { TAILLE_MAX_LOGO } from "@/server/sponsors/validation/affichage";

const PIECE = {
  id: "p1",
  nomOrigine: "recu-fictif.pdf",
  typeMime: "application/pdf",
  tailleOctets: 1024,
  deposeePar: "Habilité Fictif",
  deposeeLe: "2027-06-16T10:00:00.000Z",
  retirable: true,
};

function versement(champs: Partial<VersementLu> = {}, validable = false): VersementLu {
  return {
    id: "v1",
    montantAttenduFcfa: 1000,
    datePrevue: "2027-06-30",
    etat: "A_VALIDER",
    enRetard: false,
    montantRecuFcfa: 900,
    dateReception: "2027-06-15",
    moyen: "VIREMENT",
    justificatifs: [PIECE],
    referencePresente: false,
    reference: null,
    recuSaisiPar: "Habilité Fictif",
    recuModifiePar: null,
    validePar: null,
    valideLe: null,
    annulePar: null,
    annuleLe: null,
    motifAnnulation: null,
    permissions: { modifiable: true, supprimable: false, validable, annulable: false },
    ...champs,
  };
}

const societe = (champs: Partial<Parameters<typeof etatAffichage>[0]> = {}) => ({
  etape: "CONFIRME" as const,
  aUnLogo: true,
  masqueeDuSite: false,
  ...champs,
});

describe("affichage public", () => {
  it("dit l’état en clair", () => {
    expect(etatAffichage(societe()).libelle).toBe("Visible sur le site");
    expect(etatAffichage(societe({ etape: "EN_NEGOCIATION" })).libelle).toBe(
      "Masqué\u00A0: pas encore confirmé",
    );
    expect(etatAffichage(societe({ aUnLogo: false })).libelle).toBe("Masqué\u00A0: pas de logo");
    expect(etatAffichage(societe({ masqueeDuSite: true })).libelle).toBe("Retiré de l’affichage");
  });

  it("n’est visible que confirmée, avec logo et non retirée", () => {
    for (const etape of ETAPES_SPONSOR) {
      for (const aUnLogo of [true, false]) {
        for (const masqueeDuSite of [true, false]) {
          expect(etatAffichage({ etape, aUnLogo, masqueeDuSite }).cle === "visible").toBe(
            etape === "CONFIRME" && aUnLogo && !masqueeDuSite,
          );
        }
      }
    }
  });

  it("nomme aussi les causes suivantes", () => {
    expect(etatAffichage(societe({ masqueeDuSite: true, aUnLogo: false })).detail).toContain(
      "Il manque aussi un logo",
    );
    expect(
      etatAffichage(societe({ etape: "CONTACTE", masqueeDuSite: true })).detail,
    ).toContain("même confirmée");
  });

  it("prévient avant la confirmation selon ce qui se passera vraiment", () => {
    expect(avertissementConfirmation(societe({ etape: "CONTACTE" }))).toContain(
      "apparaîtra aussitôt sur le site public",
    );
    expect(avertissementConfirmation(societe({ etape: "CONTACTE", aUnLogo: false }))).toContain(
      "dès qu’elle aura un logo",
    );
    expect(
      avertissementConfirmation(societe({ etape: "CONTACTE", masqueeDuSite: true })),
    ).toContain("restera absente");
    expect(avertissementConfirmation(societe())).toBeNull();
  });

  it("prévient avant l’envoi d’un logo aussitôt public", () => {
    expect(consequenceLogo(societe({ aUnLogo: false }))).toContain("dès l’envoi du logo");
    expect(consequenceLogo(societe())).toContain("remplacera aussitôt");
    expect(consequenceLogo(societe({ etape: "CONTACTE" }))).toBeNull();
    expect(consequenceLogo(societe({ masqueeDuSite: true }))).toBeNull();
  });
});

describe("logo", () => {
  it("accepte JPEG, PNG et WebP dans la limite", () => {
    for (const nom of ["logo.jpg", "LOGO.JPEG", "logo.png", "logo.webp"]) {
      expect(refusLogo(nom, TAILLE_MAX_LOGO)).toBeNull();
    }
  });
  it("dit quoi faire d’un fichier refusé", () => {
    expect(refusLogo("logo.svg", 10)).toContain("version PNG");
    expect(refusLogo("photo.heic", 10)).toContain("en PNG ou en JPEG");
    expect(refusLogo("logo", 10)).toContain("n’est pas accepté");
    expect(refusLogo("logo.png", 0)).toBe("Ce fichier est vide.");
    expect(refusLogo("logo.png", TAILLE_MAX_LOGO + 1)).toContain("5\u00A0Mo");
  });
});

describe("état d’un versement", () => {
  it("a un libellé par état, le retard compris", () => {
    const libelle = (etat: VersementLu["etat"], enRetard = false) =>
      libelleVersement({ etat, enRetard });
    expect(libelle("ATTENDU")).toBe("Attendu");
    expect(libelle("ATTENDU", true)).toBe("Attendu, en retard");
    expect(libelle("A_VALIDER")).toBe("Reçu, à valider");
    expect(libelle("VALIDE")).toBe("Validé");
    expect(libelle("ANNULE")).toBe("Annulé");
  });
  it("montre le montant reçu dès qu’il est saisi", () => {
    expect(montantAffiche(versement())).toBe(900);
    expect(montantAffiche(versement({ montantRecuFcfa: null }))).toBe(1000);
  });
});

describe("double regard", () => {
  it("ne permet de valider qu’avec le droit ET un justificatif", () => {
    expect(controleValidation(versement({}, true))).toMatchObject({
      possible: true,
      raison: null,
    });
    expect(controleValidation(versement({ justificatifs: [] }, true))?.possible).toBe(false);
    expect(controleValidation(versement({}, false))?.possible).toBe(false);
  });

  it("dit pourquoi à qui a touché à la réception ou aux justificatifs", () => {
    const controle = controleValidation(versement());
    expect(controle?.raison).toContain("vous avez saisi ou corrigé la réception");
    expect(controle?.raison).toContain("ajouté ou retiré un justificatif");
    expect(controle?.conseil).toBeNull();
  });

  it("conseille à l’auteur de joindre lui-même la pièce", () => {
    const { conseil } = controleValidation(versement({ justificatifs: [] }))!;
    expect(conseil).toContain("Joignez vous-même le justificatif");
    expect(conseil).toContain("troisième compte");
  });

  it("déconseille au futur valideur de joindre la pièce manquante", () => {
    const { raison, conseil } = controleValidation(versement({ justificatifs: [] }, true))!;
    expect(raison).toContain("il manque un justificatif");
    expect(conseil).toContain("Demandez à Habilité Fictif");
    expect(conseil).toContain("vous ne pourrez plus valider");
  });

  it("signale un auteur inconnu et l’absence d’un second compte", () => {
    expect(controleValidation(versement({ recuSaisiPar: null }))?.raison).toContain("Personne");
    expect(controleValidation(versement(), { seulCompte: true })?.conseil).toContain(
      "un administrateur doit en habiliter un",
    );
  });

  it("n’a rien à contrôler avant la réception, ni une fois validé ou annulé", () => {
    expect(controleValidation(versement({ etat: "ATTENDU" }, true))?.possible).toBe(false);
    expect(controleValidation(versement({ etat: "VALIDE" }, true))).toBeNull();
    expect(controleValidation(versement({ etat: "ANNULE" }, true))).toBeNull();
  });

  it("prévient avant la saisie d’une réception", () => {
    const attendu = versement({ etat: "ATTENDU", recuSaisiPar: null, justificatifs: [] });
    expect(consignesReception(attendu).join(" ")).toMatch(
      /ne pourrez pas valider.*Joignez ensuite vous-même/,
    );
    expect(consignesReception(versement({}, true))[0]).toContain("Vous pourriez valider");
    expect(
      consignesReception(versement({ etat: "ATTENDU", recuSaisiPar: null })).join(" "),
    ).toContain("déjà joint (Habilité Fictif)");
  });

  it("ne compte que les versements validables par ce compte", () => {
    const liste = [
      versement({ id: "a" }, true),
      versement({ id: "b", justificatifs: [] }, true),
      versement({ id: "c" }, false),
    ];
    expect(aValiderParMoi(liste).map(({ id }) => id)).toEqual(["a"]);
  });
});

describe("empreinte et totaux", () => {
  it("change avec tout ce que le valideur a lu", () => {
    const lue = empreinteVersement(versement());
    expect(empreinteVersement(versement())).toBe(lue);
    for (const change of [
      { montantRecuFcfa: 901 },
      { dateReception: "2027-06-14" },
      { moyen: "CHEQUE" as const },
      { justificatifs: [{ ...PIECE, id: "p2" }] },
      { etat: "VALIDE" as const },
    ]) {
      expect(empreinteVersement(versement(change))).not.toBe(lue);
    }
  });

  it("reprend les totaux du moteur et nomme un reste négatif", () => {
    const totaux = { promisFcfa: 10, encaisseFcfa: 4, enAttenteFcfa: 3, resteFcfa: 6 };
    expect(lignesTotaux(totaux).map(({ terme, valeur }) => [terme, valeur])).toEqual([
      ["Promis", 10],
      ["Encaissé", 4],
      ["En attente de validation", 3],
      ["Reste à encaisser", 6],
    ]);
    expect(lignesTotaux({ ...totaux, resteFcfa: -5 }).at(-1)).toEqual({
      terme: "Trop-perçu",
      valeur: 5,
    });
  });

  it("ignore les versements annulés pour libérer l’engagement", () => {
    expect(versementsOuverts([{ etat: "ANNULE" }, { etat: "VALIDE" }])).toBe(1);
    expect(versementsOuverts([{ etat: "ANNULE" }])).toBe(0);
  });
});

describe("identité", () => {
  it("ne fait un lien que d’une adresse http ou https", () => {
    expect(siteSur("https://societe.example.test/")).toBe("https://societe.example.test/");
    expect(siteSur("javascript:alert(1)")).toBeNull();
    expect(siteSur(null)).toBeNull();
  });
  it("garde le porteur actuel même sans accès", () => {
    const porteurs = [{ id: "a", nom: "Compte A" }];
    const perdu = { id: "b", nom: "Compte B", aAcces: false };
    expect(optionsPorteur(porteurs, perdu)[0]).toEqual({
      valeur: "b",
      libelle: "Compte B (n’a plus accès)",
    });
    expect(optionsPorteur(porteurs, { ...porteurs[0], aAcces: true })).toHaveLength(1);
    expect(optionsPorteur(porteurs, null)).toHaveLength(1);
  });
  it("refuse un identifiant fantaisiste", () => {
    expect(estIdentifiant("cku3k2a_b-9")).toBe(true);
    for (const faux of ["", "../x", "a b", "a?b", undefined]) expect(estIdentifiant(faux)).toBe(false);
  });
});

describe("tête de la fiche et ordre des versements", () => {
  it("range à valider, attendu, validé puis annulé, sans toucher à la liste reçue", () => {
    const lus = (["ANNULE", "VALIDE", "ATTENDU", "A_VALIDER"] as const).map((etat) => ({ etat }));
    expect(trierVersements(lus).map(({ etat }) => etat)).toEqual([
      "A_VALIDER",
      "ATTENDU",
      "VALIDE",
      "ANNULE",
    ]);
    expect(lus[0].etat).toBe("ANNULE");
  });

  it("redit les trois nombres du serveur, trop-perçu compris", () => {
    const totaux = { promisFcfa: 1000, encaisseFcfa: 400, enAttenteFcfa: 0, resteFcfa: 600 };
    expect(phraseRecu(totaux)).toMatch(/^Reçu 400\sFCFA sur 1\s000\sFCFA, reste 600\sFCFA\.$/);
    expect(phraseRecu({ ...totaux, encaisseFcfa: 1200, resteFcfa: -200 })).toContain("trop-perçu");
  });
});
