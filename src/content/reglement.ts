// Coordonnées de règlement du comité, utilisées tant que le paiement en ligne n’est pas ouvert.
//
// LISTE VIDE : le comité ne les a pas encore communiquées. Le site annonce alors qu’elles le
// seront, sans rien inventer. Dès qu’une ligne est ajoutée ici, l’étape 6, la page du club et
// le suivi l’affichent, avec le montant et la référence à rappeler.
//
// Pour chaque compte, une ligne avec quatre champs :
// - moyen : ORANGE_MONEY, MTN, MOOV, WAVE, CARTE ou VIREMENT ;
// - intitule : le nom affiché au visiteur ;
// - identifiant : le numéro à créditer, ou l’identifiant bancaire ;
// - beneficiaire : le nom du titulaire, tel que le visiteur le verra en payant.
//
// Écrire les numéros par groupes de deux ou de quatre chiffres : c’est plus lisible, et le
// contrôle des montants (tests/content.test.ts) refuse les longues suites de chiffres.
// Faire relire chaque ligne par une seconde personne : une erreur envoie l’argent ailleurs.
import type { MoyenPaiement } from "@/server/validation/constantes";

export interface CoordonneeReglement {
  moyen: MoyenPaiement;
  intitule: string;
  identifiant: string;
  beneficiaire: string;
}

export const coordonneesReglement: readonly CoordonneeReglement[] = [];
