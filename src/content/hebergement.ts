import { aVenir, type Renseignement } from "./commun";

export interface HotelOfficiel {
  nom: string;
  usages: string[];
  tarifChambreMinFcfa: number;
  tarifChambreMaxFcfa: number;
  tarifStandingFcfa: number;
  tarifSuiteMinFcfa: number;
  tarifSuiteMaxFcfa: number;
  petitDejeunerInclus: boolean;
  coordonnees: Renseignement;
}

export interface CategorieHebergement {
  libelle: string;
  nombre: number;
}

export interface CapaciteVille {
  chambresMin: number;
  chambresMax: number;
  categories: CategorieHebergement[];
}

export const hotelOfficiel: HotelOfficiel = {
  nom: "Hôtel La Grâce",
  usages: ["Formations", "Dîner Gala", "Hébergement des officiels"],
  tarifChambreMinFcfa: 17_000,
  tarifChambreMaxFcfa: 90_000,
  tarifStandingFcfa: 35_000,
  tarifSuiteMinFcfa: 45_000,
  tarifSuiteMaxFcfa: 90_000,
  petitDejeunerInclus: true,
  coordonnees: aVenir(),
};

export const capaciteVille: CapaciteVille = {
  chambresMin: 1_000,
  chambresMax: 1_200,
  categories: [
    { libelle: "Hôtels haut standing", nombre: 13 },
    { libelle: "Hôtels moyen standing", nombre: 27 },
    { libelle: "Établissements standards", nombre: 26 },
  ],
};

export const autresHotelsPartenaires: Renseignement = aVenir();

export const priseEnCharge: string = "Les délégués logent à leur charge.";

export const navettes: string =
  "Cars entre hôtels, Village et sites pendant les cinq jours.";

export const securiteSante: string =
  "Poste médical et ambulance, agents de sécurité, sur toute la durée.";

// Tant que les coordonnées de l’hôtel sont à venir, ne pas presser de réserver.
export const conseilReservation: string =
  "Les coordonnées de réservation seront publiées ici. Pensez à votre hébergement dès votre inscription.";
