# Budget (serveur) : contrat pour les écrans

Recettes, prévisions, rapports et arrêtés. Les lignes de budget et les **dépenses** restent
celles de la gestion de projet (`../projet/README.md`) : ce module les lit seulement. Tout
compte actif lit ; **rien n'est public**. Les règles sont dans `droits.ts` (`REGLAGES`).

## Conventions

- Retour : `{ ok: true, …champs } | { ok: false, erreurs: Record<champ, string[]> }`.
- Sans session ou compte désactivé : `_global: ["Accès refusé."]`. La session est vérifiée
  avant la validation. Droit manquant et refus d'état (recette verrouillée, double regard) :
  sous `_global`. Autres règles métier : sous le champ indiqué.
- Les entrées sont des **objets**, même pour un seul identifiant (`{ recetteId }`).
- Dates `"AAAA-MM-JJ"`, mois `"AAAA-MM"` (2020 à 2040). Montants entiers en FCFA,
  1 000 000 000 au plus (prévision : 0 admis). Pagination : `page`, `parPage` (25, 100 au plus).
- Une écriture réussie rafraîchit `/admin`.

## Droits

| Opération | Administrateur | Trésorerie | Autre compte actif |
| --- | --- | --- | --- |
| Lire rapports, recettes, prévisions, paramètres, arrêtés ; exporter | oui | oui | oui |
| Saisir, modifier, supprimer une recette non validée ; prévisions | oui | oui | non |
| Valider une recette (jamais celui qui l'a saisie ou modifiée) | oui | oui | non |
| Annuler une recette validée ; exercice, catégories ; arrêter les comptes | oui | non | non |

**Détail du sponsoring par entreprise** : administrateurs et habilités « sponsoring »
seulement. Pour les autres, les clés `recettes.sponsoring.parEntreprise` et
`horsTresorerie.apportsEnNature.parEntreprise` sont **absentes** (écran, CSV et arrêtés) :
tester leur présence. Le total « Sponsoring » reste visible de tous : avec un seul sponsor,
il révèle son montant.

## Actions et lectures (`actions/`)

| Fonction | Entrée | Sortie | Erreurs propres |
| --- | --- | --- | --- |
| `listerRecettes` | `{ categorieId?, statut?, page?, parPage? }` | `Page<VueRecette>` (avec `droits` par ligne) | |
| `saisirRecette` | `{ categorieId, libelle, montantFcfa, date, documentId?, depenseRembourseeId? }` | `{ id }` | catégorie hors service ; `date` future ; justificatif ; remboursement |
| `modifierRecette` | `{ recetteId, …mêmes champs? }` | `{ id }` | idem ; « Recette introuvable. » (`recetteId`) |
| `supprimerRecette`, `validerRecette` | `{ recetteId }` (`validerRecette` : `empreinte?`) | `{ id }` | validée ou annulée ; saisie ou modifiée par vous |
| `annulerRecette` | `{ recetteId, motif }` | `{ id }` | seule une recette validée |
| `listerPrevisions` | aucune | `{ previsions, totalFcfa, droits: { gerer } }` | |
| `creerPrevision` | `{ type, formule?, categorieId?, libelle?, montantPrevuFcfa }` | `{ id }` | en double (`libelle`) |
| `modifierPrevision` | `{ previsionId, libelle?, montantPrevuFcfa? }` | `{ id }` | « Prévision introuvable. » |
| `supprimerPrevision` | `{ previsionId }` | `{ id }` | idem |
| `importerPrevisions` | `{ contenu }` | `{ creees, ignorees }` | `ligne.<n>`, `contenu` |
| `lireParametresBudget` | aucune | `{ devise: "FCFA", exercice, categories, droits: { regler } }` | |
| `definirExercice` | `{ dateDebut?, dateFin? }` (absent = effacé) | les deux dates | fin avant début |
| `creerCategorieRecette` | `{ libelle }` | `{ id }` | en double |
| `modifierCategorieRecette` | `{ categorieId, libelle?, active? }` | `{ id }` | idem ; introuvable |
| `lireTableauDeBordBudget` | aucune | `TableauDeBord` | |
| `lireTresorerie` | `{ du?, au? }` (mois) | `Tresorerie` | 120 mois au plus (`au`) |
| `lireSituationCommissions` | `{ commission? }` | `Situation` (dépense en attente : `administrateurRequis?`, seconde approbation réservée à un administrateur) | |
| `lireCompteRenduFinancier` | aucune | `{ compteRendu, dernierArrete, posterieurAuDernierArrete }` | |
| `arreterComptes` | `{ date, note? }` | `{ id }` | `date` future |
| `listerArretes` | aucune | `{ arretes }` | |
| `lireArrete` | `{ arreteId }` | `Arrete` (avec `compteRendu`, `integre`) | « Arrêté introuvable. » |

`VueRecette.empreinte?` rendue à `validerRecette` fait refuser (`_global`, « modifiée
entre-temps ») une recette changée depuis sa lecture, nouvelle version du justificatif
comprise. Absente : aucun contrôle.

Une catégorie ne se supprime pas : elle se désactive (quatre au départ : Dons, Subventions,
Ventes, Autres). Le justificatif d'une recette est facultatif (tout document visible du
compte). Les libellés des recettes sont lus par tout le comité : pas de nom d'entreprise
sponsor. Le type et la cible d'une prévision ne changent pas ; la prévision de sponsoring est
unique et son libellé est imposé.

## Schémas zod (`validation.ts`, importable côté formulaire)

`saisieRecetteSchema`, `modificationRecetteSchema`, `recetteIdSchema`,
`annulationRecetteSchema`, `filtresRecettesSchema`, `creationPrevisionSchema`,
`modificationPrevisionSchema`, `previsionIdSchema`, `importPrevisionsSchema`,
`exerciceSchema`, `creationCategorieSchema`, `modificationCategorieSchema`,
`periodeTresorerieSchema`, `situationSchema`, `arretSchema`, `arreteIdSchema`.

## Routes

| Route | Accès | Codes |
| --- | --- | --- |
| `GET /api/budget/export` | compte actif | 200 (CSV), 401, 403, 500 |
| `GET /api/budget/arretes/[id]/export` | compte actif | 200 (CSV), 401, 403, 404, 500 |

`HEAD` : 405. CSV en UTF-8 avec BOM, point-virgule, cellules neutralisées ; export
journalisé, `private, no-store`. La page imprimable se construit sur `CompteRendu`.

## Règles de calcul (`calcul/`)

**Recettes réalisées**, jamais ressaisies :

- inscriptions et cotisations : paiements `CONFIRME`, montant reçu s'il est connu, à la date
  de confirmation (sinon de validation, sinon de création). Les inscriptions sont ventilées
  par formule au prorata des tarifs ; l'excédent sur le total du dossier est un
  « trop-perçu », compté dans les recettes et montré à part ;
- **dossiers et clubs annulés** : leurs sommes sont à part
  (`horsTresorerie.encaisseSurAnnules`), ni dans les recettes ni dans la trésorerie ;
- sponsoring : versements validés non annulés, à la date de réception ;
- apports en nature (entreprises `CONFIRME`) : valeur estimée, à part, hors trésorerie ;
- recettes saisies : validées et non annulées.

**Dépenses** : engagé = toutes les dépenses non annulées ; reste = prévu − engagé (négatif :
ligne dépassée) ; payé = statut payé ; en attente = non validée, seconde approbation comprise.

**Payée puis annulée** : ni dans le payé ni dans la trésorerie tant qu'aucune recette de
**remboursement validée** (`depenseRembourseeId`, non annulée) n'est liée. Dès la première,
**les deux comptent** : la dépense entière en sortie (à sa date de paiement, `payé` mais pas
`engagé`), la recette en entrée. Elle reste listée à part et signalée en alerte
(`payeesPuisAnnulees`, avec les `depenseId` à proposer à la saisie) **tant qu'elle n'est pas
entièrement remboursée** : chaque dépense porte `montantFcfa`, `rembourseFcfa` et
`resteARembourserFcfa` (jamais négatif), et `totalFcfa` est la somme des restes. Le total des
remboursements (en attente compris) ne dépasse pas la dépense : refus à la saisie, à la
modification et à la validation.

**Soldes** : réalisé = recettes − payé ; après engagements = réalisé − engagé non payé ;
prévisionnel = recettes prévues − dépenses prévues. Taux en pourcentage entier, `null` sans
prévision. La trésorerie couvre par défaut l'exercice, sinon les opérations enregistrées ;
`soldeOuvertureFcfa` reprend tout ce qui précède.

**Arrêté** : copie immuable du compte rendu, opérations datées jusqu'à `date` incluse, dans
leur état au moment de l'arrêté. Des déclencheurs SQLite refusent la modification, la
suppression et le remplacement (`INSERT OR REPLACE` sur le même `id` ou sur le même
`rowid`) ; les saisies continuent. `integre: false` : contenu altéré.

**`posterieurAuDernierArrete`** est vrai si la période du rapport dépasse la date arrêtée, ou
si une écriture datée jusqu'à cette date a été enregistrée ou modifiée après. **Limite** : il
ne voit pas ce qui a disparu ou n'est pas daté, par exemple la suppression d'une écriture non
validée, le retrait d'un apport en nature (engagement supprimé, entreprise qui n'est plus
confirmée) ou une prévision modifiée. Il ne garantit donc pas l'identité avec l'arrêté.

## Import des prévisions

Point-virgule, UTF-8, ligne d'en-tête facultative (première cellule « type »), 1 000 lignes au
plus : `type ; cible ; libellé ; montant prévu`. Type : libellé ou code. Cible : la formule
(inscriptions) ou la catégorie en service (autres), vide sinon. Libellé facultatif, ignoré
pour le sponsoring. Tout ou rien ; une ligne identique à une prévision existante est ignorée,
un montant différent est une erreur.

## Environnement

Aucune variable.
