/**
 * Logique d’état du parcours participant (`/inscription`). Pure : ni React, ni DOM
 * (seul `memoire.ts` touche sessionStorage, injecté ou protégé).
 * Importer depuis ce fichier uniquement.
 *
 * Étapes : 1 Pour qui, 2 Identité, 3 Formule, 4 Séjour, 5 Récapitulatif, 6 Paiement.
 * L’étape 6 n’existe qu’après la création du dossier : la saisie est alors
 * effacée (`effacerParcours`), et ces fonctions ne vont pas au-delà de 5.
 *
 * Usage
 *   const [saisie, agir] = useReducer(reducteur, undefined, saisieInitiale);
 *
 * Personnes
 * - Seul : la personne est `saisie.participants[0]` (l’éditer avec
 *   `modifierParticipant`) ; `saisie.payeur` n’est pas utilisé.
 * - Groupe : `saisie.payeur` puis `saisie.participants`. Si `payeurParticipe`,
 *   `participants[0]` est le payeur : son identité se saisit sur le payeur
 *   (les champs identité de `participants[0]` sont ignorés), il complète
 *   qualité, club, fonction, formule et séjour.
 * - Pour afficher (récapitulatif, formules, séjour), lire
 *   `participantsInscrits(saisie)` : identité résolue, personnes comptées.
 *
 * Erreurs
 * - `validerEtape(saisie, etape)` avant d’avancer ; `{}` signifie valide.
 * - Réponse serveur : `erreursAffichees(saisie, resultat.erreurs)`, puis
 *   `premiereEtapeEnErreur(...)`.
 * - Les clés rendues sont celles des champs affichés : `type`, `payeur.email`,
 *   `participants.0.nom`, `consentement`, `_global` (montrée à l’étape 5).
 *
 * Restauration
 *   au montage : `const m = restaurerParcours(); if (m) agir({ type: "remplacer", saisie: m.saisie })`
 *   à chaque changement : `sauvegarderParcours(saisie, etape)` (après le montage,
 *   pour ne pas écraser la mémoire avec la saisie vierge).
 *   Borner toute étape demandée (historique) avec `etapeAccessible(saisie)`.
 */
export * from "./saisie";
export * from "./reducteur";
export * from "./envoi";
export * from "./validation";
export * from "./memoire";
