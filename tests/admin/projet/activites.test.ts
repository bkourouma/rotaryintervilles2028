import { describe, expect, it } from "vitest";

import {
  colonneOuverte,
  depotDirect,
  repartir,
} from "@/components/admin/projet/activites/colonnes";
import {
  compterFiltres,
  decrireFiltres,
  estAffecte,
  filtresMoteur,
  nettoyerFiltres,
  personnesDe,
} from "@/components/admin/projet/activites/filtres";
import {
  compterContenu,
  enCoursPendant,
  grilleDuMois,
  lireCadre,
  lundiDe,
  moisVoisin,
  prochaineEcheance,
  rangerParJour,
  semaineVoisine,
  titreMois,
  titreSemaine,
} from "@/components/admin/projet/activites/periodes";
import { decouperGroupes, regrouper } from "@/components/admin/projet/activites/regroupement";
import { retourVue } from "@/components/admin/projet/activites/vues";
import type { ResumeActivite, VueJalon } from "@/server/projet/lectures/vues";
import { nomCommission } from "@/server/projet/referentiel";

const plat = (texte: string) => texte.replace(/\u00A0/g, " ");
// Un vendredi.
const JOUR = "2027-01-01";

let numero = 0;
function activite(champs: Partial<ResumeActivite> = {}): ResumeActivite {
  const commission = champs.commission ?? "transport";
  numero += 1;
  return {
    id: `act${numero}`,
    titre: `Activité d’essai ${numero}`,
    commission,
    nomCommission: nomCommission(commission),
    statut: "A_FAIRE",
    motifBlocage: null,
    priorite: "NORMALE",
    avancement: 0,
    dateDebut: null,
    echeance: null,
    enRetard: false,
    responsable: null,
    participants: [],
    etiquettes: [],
    sousTaches: { faites: 0, total: 0 },
    ...champs,
  };
}
const personne = (id: string, nom = `Personne Fictive ${id}`) => ({ id, nom });

describe("filtres", () => {
  it("garde les valeurs valides et ignore le reste", () => {
    expect(
      nettoyerFiltres({
        commission: "transport",
        statut: "EN_COURS",
        priorite: "URGENTISSIME",
        personne: "compte-1",
        echeanceDu: "2027-02-30",
        enRetard: "on",
        texte: "  salle   de bal ",
        retour: "/admin",
      }),
    ).toEqual({
      commission: "transport",
      statut: "EN_COURS",
      personne: "compte-1",
      enRetard: true,
      texte: "salle de bal",
    });
    expect(nettoyerFiltres({ commission: "inconnue", personne: "a b", texte: "   " })).toEqual({});
    expect(nettoyerFiltres({ enRetard: "off", statut: null })).toEqual({});
    expect(nettoyerFiltres({ texte: "x".repeat(300) }).texte).toHaveLength(100);
  });

  it("remet deux dates inversées dans l’ordre", () => {
    expect(nettoyerFiltres({ echeanceDu: "2027-03-10", echeanceAu: "2027-03-01" })).toEqual({
      echeanceDu: "2027-03-01",
      echeanceAu: "2027-03-10",
    });
  });

  it("compte une période pour un seul filtre", () => {
    expect(compterFiltres({})).toBe(0);
    expect(compterFiltres({ echeanceDu: "2027-03-01", echeanceAu: "2027-03-10" })).toBe(1);
    expect(compterFiltres({ enRetard: true, texte: "a", echeanceAu: "2027-03-10" })).toBe(3);
  });

  it("retient responsables et participants, et ne confie que le reste au moteur", () => {
    const a = activite({ responsable: personne("r"), participants: [personne("p")] });
    expect(estAffecte(a, "r")).toBe(true);
    expect(estAffecte(a, "p")).toBe(true);
    expect(estAffecte(a, "x")).toBe(false);
    expect(filtresMoteur({ personne: "p", statut: "BLOQUEE" })).toEqual({ statut: "BLOQUEE" });
  });

  it("ne propose que les personnes des activités reçues, soi d’abord, sans doublon", () => {
    const liste = [
      activite({ responsable: personne("a", "Zoé"), participants: [personne("moi", "Yves")] }),
      activite({ responsable: personne("b", "Élise"), participants: [personne("a", "Zoé")] }),
    ];
    expect(personnesDe(liste, "moi").map(({ nom }) => nom)).toEqual(["Yves", "Élise", "Zoé"]);
    expect(personnesDe([], "moi")).toEqual([]);
  });

  it("se lisent en toutes lettres, sans révéler une personne hors de vue", () => {
    const decrits = decrireFiltres(
      {
        texte: "bus",
        commission: "transport",
        personne: "cachee",
        statut: "A_FAIRE",
        priorite: "HAUTE",
        echeanceDu: "2027-03-01",
        echeanceAu: "2027-03-10",
        enRetard: true,
      },
      [personne("moi")],
      "moi",
    ).map(plat);
    expect(decrits).toEqual([
      "texte « bus »",
      "commission Transport",
      "personne sans activité visible",
      "statut « À faire »",
      "priorité haute",
      "échéance du 1er mars 2027 au 10 mars 2027",
      "en retard",
    ]);
    expect(decrireFiltres({ personne: "moi" }, [personne("moi")], "moi")).toEqual([
      "mes activités",
    ]);
  });
});

describe("retour à la vue", () => {
  it("garde la vue et ses réglages, sans la page ni la colonne", () => {
    expect(retourVue("/admin/projet/activites?groupe=personne&page=3")).toBe(
      "/admin/projet/activites?groupe=personne",
    );
    expect(retourVue("/admin/projet/activites/tableau?colonne=EN_COURS")).toBe(
      "/admin/projet/activites/tableau",
    );
    expect(retourVue("/admin/projet/activites/calendrier?mois=2027-03&semaine=2027-03-01")).toBe(
      "/admin/projet/activites/calendrier?mois=2027-03&semaine=2027-03-01",
    );
  });

  it("ramène toute autre adresse à la liste", () => {
    for (const valeur of [null, "https://exemple.test", "/admin/comptes", "/admin/projet"]) {
      expect(retourVue(valeur)).toBe("/admin/projet/activites");
    }
  });
});

describe("regroupement", () => {
  const contexte = { jour: JOUR, moi: "moi" };

  it("par échéance : retard, semaine, ensuite, sans date, puis closes", () => {
    const groupes = regrouper(
      [
        activite({ echeance: "2026-12-01", statut: "TERMINEE" }),
        activite(),
        activite({ echeance: "2027-02-01" }),
        activite({ echeance: "2027-01-03" }),
        activite({ echeance: "2026-12-31", enRetard: true }),
      ],
      "echeance",
      contexte,
    );
    expect(groupes.map(({ titre }) => titre)).toEqual([
      "En retard",
      "Cette semaine",
      "Ensuite",
      "Sans échéance",
      "Terminées et annulées",
    ]);
  });

  it("par commission : dans l’ordre du référentiel", () => {
    const groupes = regrouper(
      [activite({ commission: "transport" }), activite({ commission: "finances" })],
      "commission",
      contexte,
    );
    expect(groupes.map(({ titre }) => titre)).toEqual(["Finances", "Transport"]);
  });

  it("par personne : soi, les autres par nom, puis sans responsable, une fois chacune", () => {
    const groupes = regrouper(
      [
        activite(),
        activite({ responsable: personne("z", "Zoé"), participants: [personne("moi", "Yves")] }),
        activite({ responsable: personne("e", "Élise") }),
        activite({ responsable: personne("moi", "Yves") }),
      ],
      "personne",
      contexte,
    );
    expect(groupes.map(({ titre }) => titre)).toEqual([
      "Yves (vous)",
      "Élise",
      "Zoé",
      "Sans responsable",
    ]);
    expect(groupes.flatMap(({ activites }) => activites)).toHaveLength(4);
  });

  it("pagine à travers les groupes et dit la suite", () => {
    const groupes = [
      { cle: "a", titre: "A", activites: Array.from({ length: 30 }, () => activite()) },
      { cle: "b", titre: "B", activites: Array.from({ length: 5 }, () => activite()) },
    ];
    const premiere = decouperGroupes(groupes, 1, 25);
    expect(premiere).toMatchObject({ page: 1, pages: 2 });
    expect(premiere.groupes).toHaveLength(1);
    expect(premiere.groupes[0]).toMatchObject({ total: 30, suite: false });

    const derniere = decouperGroupes(groupes, 9, 25);
    expect(derniere.page).toBe(2);
    expect(derniere.groupes.map(({ activites, total, suite }) => [activites.length, total, suite]))
      .toEqual([
        [5, 30, true],
        [5, 5, false],
      ]);
    expect(decouperGroupes([], 1, 25)).toEqual({ page: 1, pages: 1, groupes: [] });
  });
});

describe("tableau", () => {
  it("rend les cinq colonnes, plafonnées, les closes de la plus récente à la plus ancienne", () => {
    const colonnes = repartir(
      [
        activite({ statut: "EN_COURS" }),
        activite({ statut: "EN_COURS" }),
        activite({ statut: "TERMINEE", echeance: "2026-10-01" }),
        activite({ statut: "TERMINEE", echeance: "2026-12-01" }),
      ],
      1,
    );
    expect(colonnes.map(({ total }) => total)).toEqual([0, 2, 0, 2, 0]);
    expect(colonnes[1].activites).toHaveLength(1);
    expect(colonnes[3].activites[0].echeance).toBe("2026-12-01");
  });

  it("ouvre la colonne demandée, sinon la première remplie", () => {
    const colonnes = repartir([activite({ statut: "BLOQUEE" })]);
    expect(colonneOuverte(colonnes, undefined)).toBe("BLOQUEE");
    expect(colonneOuverte(colonnes, "ANNULEE")).toBe("ANNULEE");
    expect(colonneOuverte(repartir([]), undefined)).toBe("A_FAIRE");
  });

  it("n’enregistre au dépôt que ce qui n’exige ni motif ni confirmation", () => {
    expect(depotDirect("A_FAIRE", "EN_COURS")).toBe(true);
    expect(depotDirect("BLOQUEE", "EN_COURS")).toBe(true);
    expect(depotDirect("EN_COURS", "BLOQUEE")).toBe(false);
    expect(depotDirect("EN_COURS", "TERMINEE")).toBe(false);
    expect(depotDirect("EN_COURS", "ANNULEE")).toBe(false);
    expect(depotDirect("TERMINEE", "EN_COURS")).toBe(false);
  });
});

describe("calendrier", () => {
  it("trouve le lundi", () => {
    expect(lundiDe(JOUR)).toBe("2026-12-28");
    expect(lundiDe("2026-12-28")).toBe("2026-12-28");
    expect(lundiDe("2027-01-03")).toBe("2026-12-28");
    expect(lundiDe("2020-01-01")).toBe("2019-12-30");
  });

  it("couvre le mois de semaines entières", () => {
    const mars = grilleDuMois("2027-03");
    expect(mars).toHaveLength(5);
    expect(mars[0][0]).toBe("2027-03-01");
    expect(mars[4][6]).toBe("2027-04-04");
    // Février 2027 commence un lundi et finit un dimanche.
    expect(grilleDuMois("2027-02")).toHaveLength(4);
    expect(grilleDuMois("2027-08")).toHaveLength(6);
  });

  it("lit le mois et la semaine de l’adresse, aujourd’hui à défaut", () => {
    expect(lireCadre({}, JOUR)).toEqual({
      mois: "2027-01",
      semaine: "2026-12-28",
      du: "2026-12-28",
      au: "2027-01-31",
    });
    expect(lireCadre({ mois: "2027-03" }, JOUR)).toMatchObject({ semaine: "2027-03-01" });
    // Le 31 mars 2027 est un mercredi : jeudi 1er avril, donc avril.
    expect(lireCadre({ semaine: "2027-03-31" }, JOUR)).toMatchObject({
      mois: "2027-04",
      semaine: "2027-03-29",
    });
    expect(lireCadre({ mois: "2027-03", semaine: "2027-03-29" }, JOUR)).toMatchObject({
      mois: "2027-03",
      semaine: "2027-03-29",
    });
    expect(lireCadre({ mois: "2027-03", semaine: "2027-06-07" }, JOUR)).toMatchObject({
      mois: "2027-03",
      semaine: "2027-03-01",
    });
    expect(lireCadre({ mois: "2027-13", semaine: "demain" }, JOUR).mois).toBe("2027-01");
  });

  it("reste dans les années du moteur", () => {
    expect(lireCadre({ mois: "2020-01" }, JOUR).du).toBe("2020-01-01");
    expect(lireCadre({ mois: "2040-12" }, JOUR).au).toBe("2040-12-31");
    expect(moisVoisin("2020-01", -1)).toBeNull();
    expect(moisVoisin("2040-12", 1)).toBeNull();
    expect(moisVoisin("2027-12", 1)).toBe("2028-01");
    expect(moisVoisin("2027-03", -1)).toBe("2027-02");
    expect(semaineVoisine("2020-01-06", -1)).toBeNull();
    expect(semaineVoisine("2027-03-29", 1)).toBe("2027-04-05");
  });

  it("nomme les périodes", () => {
    expect(titreMois("2027-02")).toBe("Février 2027");
    expect(plat(titreSemaine("2027-03-01"))).toBe("Semaine du 1er au 7 mars 2027");
    expect(plat(titreSemaine("2027-03-29"))).toBe("Semaine du 29 mars au 4 avril 2027");
    expect(plat(titreSemaine("2026-12-28"))).toBe(
      "Semaine du 28 décembre 2026 au 3 janvier 2027",
    );
  });

  it("range par jour, sans les jalons au mois", () => {
    const jalon = (champs: Partial<VueJalon>) =>
      ({ id: "j", precision: "JOUR", echeance: "2027-01-28", ...champs }) as VueJalon;
    const jours = rangerParJour({
      activites: [
        activite({ dateDebut: "2027-01-04", echeance: "2027-01-28" }),
        activite({ dateDebut: "2027-01-04" }),
        activite(),
      ],
      jalons: [jalon({}), jalon({ id: "m", precision: "MOIS", echeance: "2027-01" })],
      reunions: [],
    });
    expect([...jours.keys()].sort()).toEqual(["2027-01-04", "2027-01-28"]);
    const contenu = jours.get("2027-01-28");
    expect(contenu && plat(compterContenu(contenu))).toBe("1 jalon, 1 activité");
  });

  it("montre ce qui traverse la semaine et la prochaine échéance", () => {
    const longue = activite({ dateDebut: "2026-12-01", echeance: "2027-02-10" });
    const dansLaSemaine = activite({ dateDebut: "2026-12-01", echeance: "2027-01-02" });
    const close = activite({
      dateDebut: "2026-12-01",
      echeance: "2027-01-20",
      statut: "TERMINEE",
    });
    const liste = [longue, dansLaSemaine, close];
    expect(enCoursPendant(liste, "2026-12-28")).toEqual([longue]);
    expect(prochaineEcheance(liste, "2027-01-03")).toBe("2027-02-10");
    expect(prochaineEcheance([close], "2027-01-03")).toBeNull();
  });
});
