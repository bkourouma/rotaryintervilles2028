# Gestion de projet du comité (serveur) : contrat pour les écrans

Espace **privé** : aucune lecture ni écriture sans la session d'un compte actif. Les règles
« qui peut quoi » sont dans `droits.ts` (`REGLAGES`, `REGLAGES_GENERAUX`), nulle part
ailleurs. Ses fonctions `peut…` sont pures (utilisables pour masquer un bouton) ; le
serveur revérifie toujours avec un profil et un objet relus en base. La bibliothèque de
documents a son propre contrat : `../documents/README.md`.

## Conventions

- Retour : `{ ok: true, …champs } | { ok: false, erreurs: Record<champ, string[]> }`
  (`Resultat<T>`, `@/server/types`). Les champs de `T` sont **à plat** à côté de `ok`.
- La session est vérifiée avant la validation. Sans session ou compte désactivé :
  `{ _global: ["Accès refusé."] }`.
- Droit manquant : `_global: DROITS_INSUFFISANTS` (« Vous n'avez pas les droits
  nécessaires… »), sauf message précis indiqué plus bas.
- Objet absent **ou invisible** : « … introuvable. » sous `_global` (sauf mention d'un champ).
- Saisie invalide : par chemin de champ (`actions.0.responsableId`). Une entrée qui est une
  valeur simple porte le nom indiqué (`activiteId`, `commission`…).
- Exception imprévue : `_global: ERREUR_INATTENDUE`, sans détail.
- Toute écriture réussie rafraîchit `/admin` (`revalidatePath`). Les lectures ne
  rafraîchissent rien et s'appellent pendant le rendu d'une page.
- Dates : `"AAAA-MM-JJ"` (années 2020 à 2040) ; horodatages : `Date`, sauf
  `NotificationLue.creeeLe` (chaîne ISO). Montants : entiers FCFA.
- Entrées : `?` = facultatif. En **modification**, champ absent = inchangé, vide ou `null` =
  effacé (champs effaçables) ; une liste fournie remplace la liste entière.
- Pagination : `page` (1), `parPage` (25, 100 au plus). `Page<T>` =
  `{ elements, total, page, parPage, pages }`.
- Commissions : 13 identifiants stables et 4 pôles dans `referentiel.ts`. Libellés des
  statuts, priorités, rôles : `constantes.ts` (purs, importables côté formulaire).

## Rôles

« Resp. » et « membre » s'entendent **dans la commission de l'objet**. « Affecté » :
membre de la commission qui est responsable ou participant de l'activité. Trésorerie :
habilitation du compte, distincte de la commission Finances. Un compte désactivé n'a rien.

| Opération | Admin | Trésorerie | Resp. | Affecté | Membre | Tout compte |
| --- | --- | --- | --- | --- | --- | --- |
| Voir une activité, commenter | oui | | oui | oui | oui | |
| Créer, modifier une activité ; gérer les sous-tâches | oui | | oui | | | |
| Statut ouvert, avancement, cocher (activité ouverte) | oui | | oui | oui | | |
| Clore ou rouvrir (TERMINEE, ANNULEE) | oui | | oui | | | |
| Être responsable ou participant | oui | | oui | oui | oui | |
| Joindre à une activité | oui | | oui | oui | | |
| Retirer une pièce d'activité | oui | | oui | | | son auteur, s'il peut encore joindre |
| Modifier, supprimer un commentaire | oui | | | | | son auteur |
| Gérer un jalon de commission | oui | | oui | | | |
| Jalon transversal, initialisation des jalons | oui | | | | | |
| Voir un compte rendu de commission | oui | | oui | oui | oui | |
| Créer, modifier, valider un compte rendu de commission | oui | | oui | | | |
| Plénière : gérer (et voir en brouillon) | oui | | | | | |
| Plénière validée : voir | oui | | | | | oui |
| Rouvrir, supprimer un compte rendu | oui | | | | | |
| Voir et exporter tout le budget, montants compris | oui | | | | | oui |
| Gérer les lignes, importer | oui | oui | | | | |
| Saisir une dépense | oui | oui | oui | | | |
| Modifier, supprimer une dépense non validée | oui | oui | son auteur resp. | | | |
| Approuver (jamais sa propre saisie), payer | oui | oui | | | | |
| Seconde approbation, au-delà du seuil | oui | | | | | |
| Annuler une dépense, quel que soit son état | oui | | | | | |
| Régler le seuil | oui | | | | | |
| Lire le seuil | oui | | | | | oui |
| Ouvrir les justificatifs | oui | oui | oui | | | qui a déposé le fichier |
| Voir les membres d'une commission | oui | | oui | oui | oui | |
| Appartenances, trésorerie, liste des comptes | oui | | | | | |
| Tableau de bord, jalons, export des activités visibles | oui | | | | | oui |

Une dépense exige toujours le droit de saisie sur la commission : un auteur qui n'est plus
responsable (ni habilité) ne peut plus la modifier. Activité close : avancement et
sous-tâches à cocher réservés à qui peut la clore. Un objet sans commission n'a ni
responsable ni membre.

Celui qui a saisi une dépense, l'a modifiée ou a ajouté ou retiré un justificatif ne
l'approuve jamais. Il faut donc **deux comptes habilités au moins** (administrateur ou
trésorerie) pour que toute dépense puisse être validée et, au-delà du seuil, **deux
administrateurs** en plus de la personne qui saisit (ou un trésorier puis un
administrateur).

## Actions (`actions/*.ts`, « use server »)

### Activités (`activites.ts`)

| Action | Entrée | Sortie | Droit et erreurs propres |
| --- | --- | --- | --- |
| `creerActivite` | `{ titre, commission, description?, responsableId?, participantIds?, priorite? (NORMALE), dateDebut?, echeance?, jalonId?, etiquettes?: string[] }` | `{ id }` | `peutCreerActivite` ; `echeance` avant le début ; `responsableId`/`participantIds` non affectable ; « Jalon introuvable. » ; `jalonId` d'une autre commission |
| `modifierActivite` | `{ id, titre?, description?, commission?, responsableId?, participantIds?, priorite?, dateDebut?, echeance?, jalonId?, etiquettes? }` | `{ id }` | `peutModifierActivite` ; changer de commission : `peutDeplacerActivite` (comptes et jalon revérifiés) ; mêmes erreurs |
| `changerStatutActivite` | `{ id, statut, motifBlocage? }` | `{ id }` | `peutChangerStatutActivite` ; `motifBlocage` obligatoire pour BLOQUEE (3 à 500), effacé sinon |
| `modifierAvancementActivite` | `{ id, avancement: 0..100 }` | `{ id }` | `peutModifierAvancement` |
| `ajouterSousTache` | `{ activiteId, libelle }` | `{ id }` | `peutGererSousTaches` ; 100 au plus (`libelle`) |
| `renommerSousTache` | `{ id, libelle }` | `{}` | `peutGererSousTaches` ; « Sous-tâche introuvable. » |
| `cocherSousTache` | `{ id, faite: boolean }` | `{}` | `peutCocherSousTache` |
| `ordonnerSousTaches` | `{ activiteId, sousTacheIds }` (toutes, dans l'ordre) | `{}` | `peutGererSousTaches` ; liste périmée (`sousTacheIds`) |
| `supprimerSousTache` | `sousTacheId` | `{}` | `peutGererSousTaches` |

Aucune action ne supprime une activité : utilisez le statut ANNULEE.

### Appartenances et trésorerie (`appartenances.ts`)

| Action ou lecture | Entrée | Sortie | Droit et erreurs propres |
| --- | --- | --- | --- |
| `ajouterAppartenance` | `{ compteId, commission, role? (MEMBRE) }` | `{}` | admin ; « Compte introuvable. » ou désactivé (`compteId`) ; déjà membre (`commission`) |
| `changerRoleCommission` | `{ compteId, commission, role }` | `{}` | admin ; non membre (`commission`) |
| `retirerAppartenance` | `{ compteId, commission }` | `{}` | idem ; les activités confiées ne changent pas |
| `accorderTresorerie`, `retirerTresorerie` | `compteId` | `{}` | admin ; accorder refusé à un compte désactivé ; sans effet si déjà dans l'état |
| `lireCommissions` | aucune | `{ commissions: CommissionVue[] }` | tout compte ; `membres: null` si non visibles ; `email` et `actif` pour l'admin seul |
| `listerComptesProjet` | aucune | `{ comptes: CompteProjet[] }` (avec e-mail) | admin |
| `lireMonProfilProjet` | aucune | `{ profil: MonProfilProjet }` | son propre profil |

### Commentaires (`commentaires.ts`)

| Action ou lecture | Entrée | Sortie | Droit et erreurs propres |
| --- | --- | --- | --- |
| `ajouterCommentaire` | `{ activiteId, texte (2000 au plus), mentionIds? (20 au plus) }` | `{ id }` | `peutCommenter` ; un mentionné doit voir l'activité (`mentionIds`) |
| `modifierCommentaire` | `{ id, texte, mentionIds? }` | `{ id }` | `peutModifierCommentaire` ; « Commentaire introuvable. » |
| `supprimerCommentaire` | `commentaireId` | `{}` | `peutSupprimerCommentaire` (masqué, jamais relu) |
| `lireCommentaires` | `activiteId` | `{ commentaires: CommentaireVue[], peutCommenter }` | voir l'activité |
| `listerComptesMentionnables` | `activiteId` | `{ comptes: [{ id, nom }] }` | `peutCommenter` |

### Jalons (`jalons.ts`)

`calendrier` = `{ precision: "JOUR", echeance: "AAAA-MM-JJ" }`,
`{ precision: "MOIS", echeance: "AAAA-MM" }` ou `{ precision: "SANS_DATE", periode }`.

| Action | Entrée | Sortie | Droit et erreurs propres |
| --- | --- | --- | --- |
| `initialiserJalons` | aucune | `{ crees }` | admin (`peutInitialiserJalons`) |
| `creerJalon` | `{ titre, description?, commission?, calendrier }` | `{ id }` | `peutGererJalon` ; sans commission : transversal |
| `modifierJalon` | `{ id, titre?, description?, commission?, calendrier? }` | `{ id }` | `peutGererJalon` (ancienne et nouvelle commission) ; activités d'une autre commission rattachées (`commission`) ; « Jalon introuvable. » |
| `changerStatutJalon` | `{ id, statut: A_VENIR, ATTEINT ou ANNULE }` | `{ id }` | `peutGererJalon` |
| `supprimerJalon` | `jalonId` | `{}` | `peutGererJalon` ; refusé pour un jalon de la feuille de route ou avec des activités |

### Comptes rendus (`reunions.ts`)

| Action ou lecture | Entrée | Sortie | Droit et erreurs propres |
| --- | --- | --- | --- |
| `creerCompteRendu` | `{ titre, date, commission? (absente : plénière), lieu?, lienVisio? (http ou https), ordreDuJour?, presentIds?, invites?: string[], decisions?: string[], actions?: [{ libelle, commission?, responsableId?, echeance? }] }` | `{ id }` | `peutCreerCompteRendu` ; présent invalide (`presentIds`) ; `actions.N.responsableId` |
| `modifierCompteRendu` | `{ id, …mêmes champs }` ; chaque action garde son `id` | `{ id }` | `peutCreerCompteRendu` ; validé : « repassez-le en brouillon » ; `actions.N.id` inconnu ; action convertie retirée (`actions`) |
| `validerCompteRendu` | `compteRenduId` | `{ id }` | `peutValiderCompteRendu` ; déjà validé ; notifie présents et membres |
| `rouvrirCompteRendu` | `compteRenduId` | `{ id }` | `peutRouvrirCompteRendu` (admin) ; déjà en brouillon |
| `supprimerCompteRendu` | `compteRenduId` | `{}` | `peutSupprimerCompteRendu` (admin, brouillon) ; refusé s'il a eu une pièce jointe (même retirée) ou une action convertie |
| `convertirActionEnActivite` | `{ actionId, titre?, description?, commission?, responsableId?, echeance?, priorite? }` (absent : valeur de l'action) | `{ activiteId }` | `peutConvertirAction` ; « Action introuvable. » ; non validé ; déjà convertie ; `commission` requise ; erreurs de `creerActivite` |
| `listerComptesRendus` | `{ commission?, pleniere?, statut?, du?, au?, page?, parPage? }` | `{ comptesRendus: Page<CompteRenduResume>, commissionsCreables, peutCreerPleniere }` | visibles seulement |
| `lireCompteRendu` | `compteRenduId` | `{ compteRendu: CompteRenduVue }` (avec `droits`, `peutConvertir`) | `peutVoirCompteRendu` |
| `listerComptesPresentables` | `{ commission? }` | `{ comptes: [{ id, nom }] }` | `peutCreerCompteRendu` : **passez la commission**, sans elle admin seul |

### Budget (`budget.ts`)

Tout compte actif lit tout.

#### Modèles

| Modèle | Contenu |
| --- | --- |
| `LigneBudget` | prévision d'une commission : `commission`, `libelle` (unique dans la commission), `montantPrevuFcfa` |
| `Depense` | rattachée à une ligne (sa commission vient de là) : `montantFcfa`, `date`, `beneficiaire`, `statut`, saisie, modification, validation, paiement et annulation (qui, quand ; motif de l'annulation) |
| `ApprobationDepense` | historique : `depenseId`, `approbateurId`, `createdAt`, `annuleeLe`, `annuleeParId`. Jamais supprimée |
| `ReglageBudget` | une seule ligne (`id = "budget"`) : `seuilSecondeApprobationFcfa` (absent : aucun seuil), `modifieParId` |

Montants en entiers FCFA.

#### Statuts d'une dépense

`statut` vaut `ENGAGEE` (dès la saisie) ou `PAYEE`. La validation n'est pas un statut :
`valideeLe` et `valideeParId` sont renseignés par la **dernière** approbation exigée.

| État | Repère | Ce qui reste possible |
| --- | --- | --- |
| Saisie ou partiellement approuvée | `ENGAGEE`, `valideeParId` absent | modifier, joindre, approuver ; supprimer si jamais approuvée |
| Validée | `ENGAGEE`, `valideeParId` renseigné | payer |
| Payée | `PAYEE` | rien |
| Annulée (depuis n'importe lequel des états ci-dessus) | `annuleeLe` renseigné, `statut` inchangé | lire seulement |

#### Annulation

- Un **administrateur seul** (`peutAnnulerDepense`), y compris sur sa propre saisie, avec un
  motif obligatoire (3 à 500 caractères). Sans retour en arrière.
- La dépense n'est jamais supprimée : elle reste dans `listerDepenses` et `detailDepense`,
  avec `annulation: { par, le, motif }` (`null` sinon). `statut`, approbations et
  validation gardent leur dernière valeur : **testez `annulation` avant d'afficher `statut`**
  (le filtre `statut` retient donc aussi des annulées).
- Elle sort de tous les totaux (engagé, payé, reste, attente) ; seul `annuleFcfa` la
  compte. Le filtre `enAttente` l'écarte.
- Plus de modification, d'approbation, de paiement, de suppression, de seconde annulation,
  ni d'ajout ou de retrait de justificatif. Les justificatifs restent téléchargeables.
- Ses demandes d'approbation non lues sont marquées lues.
- Journal : `DEPENSE_ANNULEE`, sans montant ni motif.

#### Justificatifs et documents liés

Seule la **pièce jointe** d'une dépense est un justificatif et compte pour l'approbation.
Un document de la bibliothèque lié à une dépense est une **simple référence, pas un
justificatif** : le lier ou le délier n'annule aucune approbation ; sur une dépense validée,
payée ou annulée, le lien ne se crée ni ne se retire plus. Les écrans doivent présenter les
deux séparément.

#### Synthèses

`{ prevuFcfa, engageFcfa, payeFcfa, resteFcfa, enAttenteValidationFcfa, annuleFcfa }`, par ligne,
commission et au global (`budget/synthese.ts`) :

- prévu : montants des lignes ;
- engagé : **toutes** les dépenses non annulées, payées et non validées comprises ;
- payé : la part de l'engagé au statut `PAYEE` ;
- reste : prévu moins engagé (négatif en dépassement) ;
- en attente de validation : la part de l'engagé sans `valideeParId`, dépenses en attente
  de seconde approbation comprises (le filtre `enAttente` retient les mêmes) ;
- annulé : total des dépenses annulées, hors de tous les montants ci-dessus (dernière
  colonne du CSV).

#### Approbations et seuil

- Une approbation d'un compte « trésorerie » ou d'un administrateur suffit, sauf si le
  montant est **strictement supérieur** au seuil : il en faut alors une seconde, d'un
  **administrateur** différent du premier approbateur.
- Le seuil se saisit dans l'application (administrateur) ; il n'a pas de valeur par défaut.
  Sans seuil, une approbation suffit. `0` : toute dépense en exige deux.
- L'exigence s'évalue **à chaque approbation**. Changer le seuil ne valide ni n'invalide
  rien : une dépense en attente le reste jusqu'à une nouvelle approbation, d'un compte qui
  ne l'a pas encore approuvée (un trésorier peut la donner si le montant ne dépasse plus
  le seuil). Une dépense validée le reste.
- Toute modification de la dépense, ajout ou retrait d'un justificatif **annule** les
  approbations en cours ; elles restent dans l'historique. Les approbateurs sont prévenus
  à nouveau.
- Une dépense qui a une approbation, même annulée, ne se supprime plus.
- Une approbation donnée reste comptée si son auteur perd ensuite son habilitation ou est
  désactivé.
- Notifications `DEPENSE_A_VALIDER` : à la saisie, aux approbateurs ; après la première
  approbation d'une dépense au-delà du seuil, aux administrateurs pouvant donner la seconde.
- Les dépenses validées avant l'historique y ont été reprises par la migration.
- Règles : `droits.ts` (`validerDepense`, `secondeApprobationDepense`,
  `approbationsRequises`, `etatApprobation`, `peutValiderDepense(profil, depense, seuil)`).

`VueDepense` porte `approbations: { approbateur, le, annuleeLe, annuleePar }[]`,
`approbationsRequises`, `approbationsManquantes` et `administrateurRequis`. Validée :
`requises` est le nombre obtenu et `manquantes` vaut 0.

Un appel à `modifierDepense` sans changement réel réussit sans rien écrire : pas
d'approbation annulée, pas de trace.

Journal : `DEPENSE_APPROUVEE` (approbation qui ne suffit pas), `DEPENSE_VALIDEE`,
`DEPENSE_APPROBATIONS_ANNULEES`, `SEUIL_APPROBATION_MODIFIE` (avec l'ancienne et la
nouvelle valeur).

#### Actions

| Action ou lecture | Entrée | Sortie | Droit et erreurs propres |
| --- | --- | --- | --- |
| `syntheseBudget` | aucune | `{ commissions: BudgetCommission[], global }` | tout compte |
| `budgetCommission` | `commission` | `BudgetCommission` (synthèse, `lignes`, `droits`) | tout compte |
| `listerDepenses` | `{ commission?, ligneId?, statut?, enAttente?, page?, parPage? }` | `Page<VueDepense>` | tout compte |
| `compterDepensesAApprouver` | aucune (compte connecté) | `{ nombre }` : dépenses dont `droits.valider` est vrai | tout compte |
| `detailDepense` | `depenseId` | `VueDepense` (avec `droits`) | tout compte ; « Dépense introuvable. » |
| `creerLigneBudget` | `{ commission, libelle, montantPrevuFcfa (0 admis) }` | `{ id }` | `peutGererLigneBudget` ; `libelle` en double |
| `modifierLigneBudget` | `{ ligneId, libelle?, montantPrevuFcfa? }` | `{ id }` | idem ; « Ligne de budget introuvable. » (`ligneId`) |
| `supprimerLigneBudget` | `ligneId` | `{ id }` | idem ; refusé si elle a des dépenses |
| `saisirDepense` | `{ ligneId, libelle, montantFcfa (1 à 1 000 000 000), date, beneficiaire? }` | `{ id }` | `peutSaisirDepense` ; notifie les validateurs |
| `modifierDepense` | `{ depenseId, ligneId?, libelle?, montantFcfa?, date?, beneficiaire? }` | `{ id }` | `peutModifierDepense` (et saisie sur la nouvelle commission) ; « validée » |
| `supprimerDepense` | `depenseId` | `{ id }` | `peutSupprimerDepense` ; refusé si elle a eu une approbation ou un justificatif (même annulée ou retiré) |
| `validerDepense` | `depenseId` | `{ id, validee }` (`false` : seconde approbation attendue) | `peutValiderDepense` ; déjà validée ; « un autre compte habilité doit la valider » ; « déjà approuvé » ; « revient à un administrateur » |
| `annulerDepense` | `{ depenseId, motif }` | `{ id }` | `peutAnnulerDepense` (administrateur) ; « déjà annulée » ; `motif` |
| `lireSeuilApprobation` | aucune | `{ seuilFcfa: number \| null, droits: { regler } }` | tout compte |
| `reglerSeuilApprobation` | `{ seuilFcfa }` (obligatoire ; vide ou `null` : effacé) | `{ seuilFcfa }` | `peutReglerSeuilApprobation` (administrateur) |
| `marquerDepensePayee` | `depenseId` | `{ id }` | `peutPayerDepense` ; validation préalable ; déjà payée |
| `importerBudget` | `{ contenu }` (texte CSV UTF-8 `commission;libellé;montant prévu`, 200 000 caractères et 1000 lignes au plus) | `{ creees, ignorees }` | `peutImporterBudget` ; tout ou rien ; erreurs `contenu` et `ligne.N` |

### Pièces jointes (`pieces-jointes.ts`)

| Action ou lecture | Entrée | Sortie | Droit et erreurs propres |
| --- | --- | --- | --- |
| `lirePiecesJointes` | un seul de `{ activiteId }`, `{ compteRenduId }`, `{ depenseId }` | `{ pieces: PieceVue[], peutJoindre }` | voir le parent ; justificatifs filtrés par `peutVoirPieceJointe` |
| `supprimerPieceJointe` | `pieceJointeId` | `{}` | `peutSupprimerPieceJointe` ; « Pièce jointe introuvable. » ; parent validé |

La suppression est réversible en base ; le fichier reste sur le disque.

### Notifications (`notifications.ts`), toujours celles du compte connecté

Types et libellés : `TYPES_NOTIFICATION` dans `constantes.ts`. `RELANCE_SPONSOR` (« Relance de
sponsor ») vient du module sponsors, sans lien vers un objet.

| Action ou lecture | Entrée | Sortie |
| --- | --- | --- |
| `listerNotifications` | `{ page?, parPage?, nonLuesSeulement? }` | `{ notifications: NotificationLue[], total, nonLues, page, parPage }` (pas un `Page<T>`) |
| `compterNotificationsNonLues` | aucune | `{ nonLues }` |
| `marquerNotificationLue` | `id` | `{ id }` ; « Notification introuvable. » (aussi celle d'un autre) |
| `marquerToutesNotificationsLues` | aucune | `{ marquees }` |
| `lirePreferencesNotifications` | aucune | `{ rappelsCourriel }` |
| `modifierPreferencesNotifications` | `{ rappelsCourriel: boolean }` | `{ rappelsCourriel }` |

## Lectures (`actions/lectures.ts`)

| Lecture | Entrée | Sortie | Droit |
| --- | --- | --- | --- |
| `lireMesActivites` | `{ inclureCloses? }` | `{ activites: ResumeActivite[] }` | les siennes, commissions visibles |
| `lireTableauCommission` | `commission` | `{ commission, nom, colonnes, droits: { creer } }` | voir la commission |
| `lireCalendrier` | `{ du, au }` (`au` non antérieur) | `{ du, au, activites, jalons, reunions }` | visibles seulement |
| `lireTableauDeBord` | aucune | `{ compteARebours, global, poles, activitesEnRetard, activitesBloquees, prochainsJalons }` | tout compte : nombres pour tout, titres du visible seul |
| `rechercherActivites` | `{ commission?, responsableId?, participantId?, statut?, priorite?, echeanceDu?, echeanceAu?, enRetard?, etiquette?, texte?, page?, parPage? }` | `Page<ResumeActivite>` | visibles seulement |
| `listerActivitesVisibles` | mêmes filtres ; `page` et `parPage` ignorés | `{ activites: ResumeActivite[], total, plafondAtteint }` : 5000 au plus, `plafondAtteint` si la liste est tronquée | visibles seulement |
| `lireActivite` | `activiteId` | `DetailActivite` à plat (sous-tâches, jalon, pièces, historique, `droits`) | voir l'activité ; « Activité introuvable. » |
| `lireJalons` | aucune | `{ jalons: JalonListe[] }` (avec `droits`, `nombreActivites`) | tout compte |
| `listerComptesAffectables` | `commission` | `{ comptes: [{ id, nom }] }` (actifs, `peutEtreAffecte`) | `peutCreerActivite` dans la commission |

`participantId` retient les activités dont ce compte est responsable **ou** participant.

Formes détaillées : `lectures/*.ts`. `lireCalendrier`, `lireTableauDeBord` et `lireJalons`
créent les jalons manquants de la feuille de route (seule écriture faite par une lecture).

## Schémas zod exportés (`validation/`, modules purs)

| Fichier | Schémas |
| --- | --- |
| `activites.ts` | `creationActiviteSchema`, `modificationActiviteSchema`, `changementStatutSchema`, `avancementSchema`, `ajoutSousTacheSchema`, `renommageSousTacheSchema`, `cochageSousTacheSchema`, `ordreSousTachesSchema`, `sousTacheIdSchema` |
| `appartenances.ts` | `ajoutAppartenanceSchema`, `changementRoleSchema`, `retraitAppartenanceSchema`, `compteIdSchema` |
| `budget.ts` | `creationLigneBudgetSchema`, `modificationLigneBudgetSchema`, `saisieDepenseSchema`, `modificationDepenseSchema`, `filtresDepensesSchema`, `seuilApprobationSchema`, `importBudgetSchema`, `exportBudgetSchema` |
| `commentaires.ts` | `ajoutCommentaireSchema`, `modificationCommentaireSchema`, `commentaireIdSchema`, `activiteIdSchema` |
| `jalons.ts` | `creationJalonSchema`, `modificationJalonSchema`, `changementStatutJalonSchema`, `jalonIdSchema`, `sansEntreeSchema` |
| `lectures.ts` | `calendrierSchema`, `mesActivitesSchema`, `filtresActivitesSchema`, `sansEntreeSchema` |
| `notifications.ts` | `listeNotificationsSchema`, `identifiantNotificationSchema`, `sansEntreeSchema`, `preferencesNotificationsSchema` |
| `pieces-jointes.ts` | `parentPieceSchema`, `pieceJointeIdSchema` |
| `reunions.ts` | `creationCompteRenduSchema`, `modificationCompteRenduSchema`, `conversionActionSchema`, `filtresComptesRendusSchema`, `comptesPresentablesSchema`, `compteRenduIdSchema` |
| `commun.ts` | briques : `titreSchema`, `dateSchema`, `montantFcfaSchema`, `commissionSchema`, `paginationSchema`… |

## Routes

Échecs au format `{ ok: false, erreurs }`, `Cache-Control: no-store`.

### `POST /api/projet/pieces-jointes?activiteId=|compteRenduId=|depenseId=`

`multipart/form-data`, **un** fichier dans le champ `fichier` ; le parent est dans l'URL, un
seul. Requête de même origine obligatoire. Succès 201 `{ ok: true, id }`. Droit :
`peutJoindrePiece`.

| Code | Cas |
| --- | --- |
| 400 | paramètres d'URL, formulaire invalide, fichier absent, vide ou multiple |
| 401 | session |
| 403 | autre origine, droit manquant, compte rendu ou dépense validés |
| 404 | parent absent ou invisible |
| 413 | plus de 10 Mo |
| 415 | extension refusée ou contenu non conforme |
| 500 | erreur inattendue |

Placez un `proxy.ts` devant cette route seulement après avoir vérifié la taille de corps
qu'il admet (`proxyClientMaxBodySize`, 10 Mo par défaut, inférieur à l'envoi complet).

### `GET /api/projet/pieces-jointes/[id]`

Seul chemin de téléchargement, droits revérifiés (`peutVoirPieceJointe`). 200 : fichier en
`Content-Disposition: attachment`, `nosniff`, `private, no-store`. 401 ; 404 (absent,
retiré, interdit ou manquant sur le disque, sans distinction) ; 500.

### `GET /api/projet/export/activites` et `/export/budget`

CSV (point-virgule, UTF-8 avec BOM), journalisé. Activités : mêmes paramètres que
`rechercherActivites` (pagination ignorée), commissions visibles ; budget :
`?commission=` facultatif, tout compte actif. Codes : 200, 400 (filtres), 401, 403 ; budget :
500 sans détail sur une erreur imprévue.

### `POST /api/projet/rappels` (planificateur externe)

Sans session : en-tête `Authorization: Bearer <CRON_SECRET>`.

```sh
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/projet/rappels
```

Fréquence : une fois par jour suffit ; une fois par heure donne le même résultat (sans
doublon) et écoule plus vite la file (100 courriels tentés au plus par appel). 200 :

```json
{ "ok": true,
  "notifications": { "echeanceProche": 0, "enRetard": 0 },
  "courriels": { "envoyes": 0, "echecs": 0, "differes": 0, "abandonnes": 0, "bloques": 0 },
  "transportConfigure": 0 }
```

401 : secret absent, trop court ou faux. 500 : traitement interrompu. Un échec d'envoi est
retenté (5 tentatives au plus) ; 3 échecs d'affilée arrêtent l'appel ; `bloques` compte les
envois sans issue connue depuis plus d'une heure, à vérifier à la main.

`POST /api/planificateur` enchaîne ces rappels avec les relances sponsors et la file de la
communication : voir « Exploitation » dans `../README.md`.

## Variables d'environnement (`.env.example`)

| Variable | Rôle | Vide |
| --- | --- | --- |
| `STORAGE_DIR` | Dossier des fichiers ; interdit sous `public/` et `.next/`. | `./storage` (relatif au dossier de lancement, ignoré par git). |
| `SMTP_HOST`, `SMTP_FROM` | Serveur et expéditeur. | Si l'un manque, aucun envoi. Les rappels par courriel sont comptés dans `differes`, sans rien écrire ni au journal des envois ni en console, et partiront après configuration s'ils sont encore pertinents. Les notifications internes sont créées. |
| `SMTP_PORT` | 465 : TLS ; sinon STARTTLS exigé (sauf serveur local). | 587 (aussi si invalide). |
| `SMTP_USER`, `SMTP_PASSWORD` | Authentification. | Si l'un manque, connexion sans authentification. |
| `CRON_SECRET` | Jeton des rappels, 32 caractères au moins. | La route refuse tout (401). |
| `APP_URL` | Lien vers `/admin` dans les courriels. | Le courriel renvoie à « l'espace du comité », sans lien. |
| `DATABASE_URL`, `SESSION_SECRET` | Base et sessions : voir `../README.md`. | |

Les courriels d'inscription utilisent ce même transport SMTP (`courriels/smtp.ts`) ;
délais et comportement détaillés dans la section « Courriels » de `../README.md`.

## Stockage des fichiers

`STORAGE_DIR`, noms aléatoires ; nom d'origine, type et taille en base. **Sauvegarder ce
dossier avec la base**, ensemble : l'un sans l'autre est inutilisable. Pièces jointes :
10 Mo au plus. Types : PDF, JPEG, PNG, WebP, DOCX, XLSX, PPTX, ODT, ODS, ODP, TXT, CSV ;
contenu contrôlé contre l'extension. Refusés : `.doc`, `.xls`, `.ppt`, formats à macros,
SVG, HTML, archives. Aucun antivirus. Constantes pour les formulaires
(`stockage/types.ts`) : `ACCEPT_FICHIER`, `TAILLE_MAX_PIECE_JOINTE`, `libelleTypeFichier`.
Le support est interchangeable (`definirStockage`).

## Tests d'accès

`tests/server/projet/acces.test.ts` couvre d'office toute action « use server » de
`projet/actions` et `documents/actions` et toute route de `/api/projet` et `/api/documents`.
