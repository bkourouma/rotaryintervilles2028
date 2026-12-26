# Sponsors (serveur) : contrat pour les écrans

Module **confidentiel** : entreprises, contacts, échanges et montants sont réservés aux
administrateurs et aux comptes habilités « sponsoring ». Seule exception publique : les
sponsors confirmés (voir « Site public »). Les règles « qui peut quoi » sont dans `droits.ts`
(`REGLAGES`), nulle part ailleurs ; ses fonctions `peut…` sont pures.

## Conventions

- Retour : `{ ok: true, …champs } | { ok: false, erreurs: Record<champ, string[]> }`, champs
  à plat à côté de `ok`.
- La session, puis l'habilitation, sont vérifiées **avant** la validation. Sans session ou
  compte désactivé : `_global: ["Accès refusé."]`. Compte non habilité : `_global:
  DROITS_INSUFFISANTS`, sans aucune donnée.
- Saisie invalide : par chemin de champ. Une entrée qui est une valeur simple porte le nom
  indiqué (`entrepriseId`…). Exception imprévue : `ERREUR_INATTENDUE`, sans détail.
- Une écriture réussie ne rafraîchit que `/admin` (`revalidatePath`).
- Dates `"AAAA-MM-JJ"` (2020 à 2040) ; montants entiers en FCFA, de 1 à 1 000 000 000.
- Entrées : `?` = facultatif. En modification : absent = inchangé, vide ou `null` = effacé.
- Pagination : `page` (1), `parPage` (25, 100 au plus).
- Une entreprise ne se supprime pas : un démarchage abandonné passe à `SANS_SUITE`.
- Libellés des enums : `constantes.ts`. Formats de partenariat : `FORMATS_INTERET`.

## Droits

| Opération | Administrateur | Habilité « sponsoring » | Autre compte actif |
| --- | --- | --- | --- |
| Lire, saisir, importer, exporter, affichage public, logo | oui | oui | non |
| Lire les demandes de partenariat (dont `listerDemandesPartenariat` de `../actions/admin.ts`) et les convertir | oui | oui | non |
| Lister, ouvrir, déposer et retirer justificatifs et preuves | oui | oui | non |
| Valider un versement (jamais qui a saisi ou modifié la réception, ni qui a ajouté ou retiré un justificatif) | oui | oui | non |
| Annuler un versement, quel que soit son état | oui | non | non |
| Régler l'objectif global | oui | non | non |
| Ordonner les sponsors du site public (`ordonnerSponsors`) | oui | non | non |
| Accorder ou retirer l'habilitation | oui | non | non |
| Indicateur agrégé (`lireIndicateurSponsoring`) | oui | oui | oui |

La trésorerie et la commission Sponsoring & partenariats ne donnent **aucun** accès, pas même
à son responsable, justificatifs compris. Il faut donc **deux comptes** (administrateur ou
habilité) pour qu'un versement puisse être validé. Celui qui saisit la réception doit aussi
joindre le justificatif ; sinon un **troisième compte** est nécessaire : ni celui qui saisit la
réception, ni celui qui ajoute ou retire une pièce ne valide. Déposer un justificatif avant
toute réception compte comme une modification. Porteur d'un dossier et responsable d'une contrepartie : comptes actifs ayant accès au module.

## Actions et lectures (`actions/`)

### Entreprises, contacts, habilitation

| Fonction | Entrée | Sortie | Erreurs propres |
| --- | --- | --- | --- |
| `listerEntreprises` | `{ etape?, format?, porteurId?, secteur?, relanceDue?, recherche?, page?, parPage? }` | `Page<ResumeEntreprise>` | |
| `lireEntreprise` | `entrepriseId` | `{ entreprise: FicheEntreprise }` | « Entreprise introuvable. » |
| `creerEntreprise` | `{ raisonSociale, nomPublic?, secteur?, siteWeb?, adresse?, notes?, origine?, porteurId? }` | `{ id }` | nom en double (`raisonSociale`) ; porteur refusé (`porteurId`) |
| `modifierEntreprise` | `{ entrepriseId, …mêmes champs? }` | `{}` | idem |
| `changerEtapeEntreprise` | `{ entrepriseId, etape, motif? }` | `{}` | `motif` obligatoire pour `REFUSE` et `SANS_SUITE` |
| `ajouterContactSponsor` | `{ entrepriseId, nom, prenoms?, fonction?, email?, telephone?, principal? }` | `{ id }` | |
| `modifierContactSponsor` | `{ contactId, …mêmes champs? }` | `{}` | « Contact introuvable. » (`contactId`) |
| `supprimerContactSponsor` | `contactId` | `{}` | idem |
| `listerDemandesNonConverties` | `{ page?, parPage? }` | `Page<DemandeNonConvertie>` | |
| `convertirDemandePartenariat` | `{ demandeId, entrepriseId?, porteurId? }` | `{ entrepriseId, contactId, entrepriseCreee }` | déjà convertie (`demandeId`) ; nom déjà pris : fournir `entrepriseId` pour rattacher |
| `importerEntreprises` | `{ contenu }` (texte du CSV) | `{ creees, contactsCrees, doublons }` | `ligne.<n>`, `contenu` |
| `listerPorteursSponsoring` | aucune | `{ porteurs: { id, nom }[] }` | |
| `listerHabilitationsSponsoring` | aucune | `{ comptes }` | administrateur seul |
| `accorderSponsoring`, `retirerSponsoring` | `compteId` | `{}` | administrateur seul ; compte introuvable ou désactivé (`compteId`) |

Toute transition d'étape est admise ; la même étape ne change rien. Un seul contact principal.

### Engagement et versements

| Fonction | Entrée | Sortie |
| --- | --- | --- |
| `lireEngagementSponsor` | `entrepriseId` | `{ engagement, versements, totaux }` |
| `definirEngagementSponsor` | `{ entrepriseId, format, libelleAutre?, nature, montantPromisFcfa?, description?, valeurEstimeeFcfa? }` | `{ id }` |
| `supprimerEngagementSponsor` | `entrepriseId` | `{ id }` |
| `planifierVersement` | `{ entrepriseId, montantAttenduFcfa, datePrevue }` | `{ id }` |
| `modifierVersement` | `{ id, montantAttenduFcfa?, datePrevue? }` | `{ id }` |
| `supprimerVersement` | `versementId` | `{ id }` |
| `saisirReceptionVersement` | `{ id, montantRecuFcfa, dateReception, moyen, documentId? }` | `{ id }` |
| `validerVersement` | `versementId`, `empreinte?` (second argument) | `{ id }` |
| `annulerVersement` | `{ id, motif, empreinte? }` (administrateur) | `{ id }` |

- Un engagement par entreprise, remplacé en entier. `libelleAutre` exigé pour `AUTRE` ;
  montant promis pour `NUMERAIRE` ; description et valeur estimée pour `EN_NATURE`.
- Versements : engagement `NUMERAIRE` seulement. Tant qu'un versement non annulé existe,
  l'engagement ne se supprime pas et ne passe pas en nature.
- États : `ATTENDU` → `A_VALIDER` (réception saisie) → `VALIDE` ; `ANNULE` depuis chacun des
  trois. Validé ou annulé, un versement ne se modifie ni ne se supprime. `permissions` (`modifiable`, `supprimable`,
  `validable`, `annulable`) dit quels boutons montrer ; `validable` ne dit pas qu'il y a un
  justificatif : regarder `justificatifs`.
- Décision sur un état périmé : chaque versement lu porte `empreinte?`. Rendue à
  `validerVersement` ou `annulerVersement`, elle fait refuser (`_global`, « modifié
  entre-temps ») si le versement ou ses justificatifs ont changé depuis la lecture. Absente :
  aucun contrôle.
- Valider exige au moins un **justificatif** non retiré : voir la section suivante.
- Un versement qui a eu un justificatif, même retiré, ne se supprime plus : il s'annule.
- **Annulation** : un administrateur seul, sur tout versement non annulé (validé ou non, avec
  ou sans réception ni justificatif), avec un motif obligatoire (3 à 500 caractères). Sans
  retour en arrière. Le versement n'est jamais supprimé : il reste dans l'historique
  (`annulePar`, `annuleLe`, `motifAnnulation`), sort de tous les totaux (module, tableau de
  bord, budget) et ne bloque plus l'engagement. Ensuite, ni modification, ni réception, ni
  validation, ni ajout ou retrait de pièce, ni seconde annulation ; les pièces restent
  téléchargeables. Le motif n'est pas au journal. Une réception saisie par erreur et non
  validée peut toujours se corriger avec `saisirReceptionVersement`.

### Justificatifs et preuves (`pieces.ts` et routes `/api/sponsors/pieces`)

Un justificatif de versement ou une preuve de contrepartie est une **pièce jointe propre au
module**, jamais un document de la bibliothèque. Seuls les administrateurs et les habilités
la listent, l'ouvrent, la déposent ou la retirent.

- Lecture : `versements[].justificatifs` et `contreparties[].preuves`, du plus ancien au
  plus récent, sans les pièces retirées : `{ id, nomOrigine, typeMime, tailleOctets,
  deposeePar, deposeeLe, retirable }[]`. Lien : `/api/sponsors/pieces/<id>` (téléchargement).
- Dépôt : `POST /api/sponsors/pieces?versementId=<id>` ou `?contrepartieId=<id>`, en
  `multipart/form-data`, un fichier dans le champ `fichier`. Mêmes types et même limite
  (10 Mo) que les justificatifs de dépenses : `accept={ACCEPT_FICHIER}` et
  `TAILLE_MAX_PIECE_JOINTE`, pris dans `src/server/projet/stockage/types.ts`. Le contenu est
  contrôlé contre l'extension. Erreurs de fichier sous `fichier`, les autres sous `_global`.
- Retrait : `retirerPieceSponsor(pieceId)` → `{}` ; « Pièce introuvable. » (`pieceId`) si elle
  est absente ou déjà retirée. Réversible en base seulement : la ligne et le fichier restent.
- Versement : dépôt et retrait possibles dès l'échéance planifiée et jusqu'à la validation.
  Qui ajoute ou retire un justificatif **ne valide jamais** ce versement. Validé ou annulé :
  plus d'ajout ni de retrait, les pièces restent téléchargeables.
- Contrepartie : dépôt et retrait à tout moment. Une contrepartie qui a eu une preuve, même
  retirée, ne se supprime plus.
- `documentId` (réception, contrepartie) est une **simple référence** facultative à un
  document de la bibliothèque : elle **ne vaut pas justificatif** ni preuve et ne compte pas
  pour valider. Tout document visible du compte est admis. Lecture : `reference: { id, titre }`,
  ou `null` avec `referencePresente: true` si le compte ne voit pas le document (ne pas
  renvoyer alors `documentId`, une valeur vide effacerait la référence). Les écrans présentent
  les deux séparément.
- Journal : `VERSEMENT_JUSTIFICATIF_AJOUTE`, `VERSEMENT_JUSTIFICATIF_RETIRE`,
  `SPONSOR_PREUVE_AJOUTEE`, `SPONSOR_PREUVE_RETIREE`, sans nom de fichier ni montant.
- Fichiers dans `STORAGE_DIR`, à sauvegarder avec la base (`../projet/README.md`).

### Échanges, relances, contreparties

| Fonction | Entrée | Sortie |
| --- | --- | --- |
| `listerEchangesSponsor` | `{ entrepriseId, page?, parPage? }` | `{ echanges, total, page, parPage }` |
| `ajouterEchangeSponsor` | `{ entrepriseId, date, type, resume, prochaineAction?, relanceLe? }` | `{ id }` |
| `modifierEchangeSponsor` | `{ id, …mêmes champs? }` | `{ id }` |
| `marquerRelanceFaite` | `echangeId` | `{ id }` |
| `creerActiviteEchange` | `{ echangeId, titre, description?, responsableId?, priorite?, echeance? }` | `{ id, activiteId }` |
| `listerContreparties` | `entrepriseId` | `{ contreparties, propositions }` |
| `ajouterContrepartie` | `{ entrepriseId, libelle, echeance?, responsableId?, statut?, documentId? }` | `{ id }` |
| `ajouterContrepartiesTypes` | `{ entrepriseId, libelles }` (parmi `propositions`) | `{ ajoutees }` |
| `modifierContrepartie` | `{ id, …mêmes champs? }` | `{ id }` |
| `supprimerContrepartie` | `contrepartieId` | `{ id }` |

- La date d'un échange n'est pas future. Déplacer `relanceLe` rouvre la relance.
- Les notifications de relance ont le type `RELANCE_SPONSOR`, **ne nomment pas
  l'entreprise et n'ont aucun lien** : l'écran renvoie vers les relances dues du tableau de
  bord. Elles vont au porteur, s'il a encore accès.
- `creerActiviteEchange` suit les droits du module projet, commission
  `sponsoring-partenariats` : administrateur ou responsable de la commission. Une activité
  par échange. **Le titre et la description sont visibles de la commission** : l'écran doit
  déconseiller d'y écrire un nom d'entreprise, et ne rien pré-remplir avec.
- `propositions` : libellés du contenu publié selon le format (aucune pour `AUTRE`).
- Une contrepartie porte `permissions: { modifiable, supprimable }`.

### Tableau de bord et affichage public

| Fonction | Entrée | Sortie |
| --- | --- | --- |
| `lireTableauSponsoring` | aucune | `TableauSponsoring` |
| `lireIndicateurSponsoring` | aucune (tout compte actif) | `{ nombreConfirmes, pourcentageObjectif }` |
| `reglerObjectifSponsoring` | `{ objectifFcfa }` (`null` ou vide : aucun ; administrateur) | `{ objectifFcfa }` |
| `lireAffichagePublic` | aucune | `{ groupes, droits?: { ordonner } }` : sponsors confirmés, en ligne ou non |
| `changerMasquageSponsor` | `{ entrepriseId, masquee }` | `{}` |
| `ordonnerSponsors` | `{ entrepriseIds }` (tout un format, dans l'ordre ; 200 au plus ; **administrateur**) | `{}` |
| `retirerLogoSponsor` | `entrepriseId` | `{}` ; « Cette entreprise n'a pas de logo. » |

`TableauSponsoring.totaux` :

| Champ | Contenu |
| --- | --- |
| `promisConfirmesFcfa` | promis en numéraire par les entreprises `CONFIRME` |
| `encaisseTotalFcfa` | tout l'argent reçu : réceptions validées non annulées, **toutes étapes** |
| `encaisseConfirmesFcfa` | la part reçue des entreprises `CONFIRME` |
| `resteAEncaisserConfirmesFcfa` | somme des `max(0, promis − encaissé)`, **entreprise confirmée par entreprise** |
| `tropPercuConfirmesFcfa` | somme des `max(0, encaissé − promis)` des confirmées, à part du reste |
| `enAttenteValidationTotalFcfa` | réceptions saisies non validées, toutes étapes |

`pourcentageObjectif` = `encaisseTotalFcfa` / objectif, arrondi à l'inférieur, `null` sans
objectif. Apports en nature à part (`enNature`). Les totaux d'UNE entreprise
(`lireEngagementSponsor`) gardent `{ promisFcfa, encaisseFcfa, enAttenteFcfa, resteFcfa }`, où
`resteFcfa` est négatif en cas de trop-perçu.

## Schémas zod (`validation/`, importables côté formulaire)

- `entreprises.ts` : `creationEntrepriseSchema`, `modificationEntrepriseSchema`,
  `changementEtapeSchema`, `ajoutContactSchema`, `modificationContactSchema`,
  `conversionDemandeSchema`, `filtresEntreprisesSchema`, `filtresExportSchema`,
  `importEntreprisesSchema` ; `LONGUEUR_MAX_IMPORT` (200 000), `MAX_LIGNES_IMPORT` (500).
- `engagements.ts` : `engagementSchema`, `planificationVersementSchema`,
  `modificationVersementSchema`, `receptionSchema`, `annulationVersementSchema`.
- `echanges.ts` : `ajoutEchangeSchema`, `modificationEchangeSchema`, `listeEchangesSchema`,
  `activiteEchangeSchema`. `contreparties.ts` : `ajoutContrepartieSchema`,
  `modificationContrepartieSchema`, `ajoutContrepartiesTypesSchema`.
- `pieces.ts` : `parentPieceSchema`, `pieceIdSchema`.
- `affichage.ts` : `masquageSchema`, `ordreAffichageSchema`, `TAILLE_MAX_LOGO`,
  `ACCEPT_LOGO`. `tableau.ts` : `objectifSchema`.

## Routes

| Route | Accès | Codes |
| --- | --- | --- |
| `GET /api/sponsors/logo/[id][?taille=]` | **publique** | 200, 404 (absent ou sponsor non public), 500 |
| `GET /api/sponsors/entreprises/[id]/logo[?taille=]` | habilités | 200, 401, 403, 404, 500 |
| `POST /api/sponsors/entreprises/[id]/logo` (multipart, champ `fichier`, même origine) | habilités | 201 `{ ok, logo }`, 400, 401, 403, 404, 413, 415, 500 |
| `POST /api/sponsors/pieces?versementId=` ou `?contrepartieId=` (multipart, champ `fichier`, même origine) | habilités | 201 `{ ok, id }`, 400, 401, 403 (dont versement validé ou annulé), 404, 413, 415, 500 |
| `GET /api/sponsors/pieces/[id]` | habilités | 200 (en pièce jointe, sans cache), 401, 403, 404, 500 |
| `GET /api/sponsors/export[?…filtres]` | habilités | 200 (CSV), 400, 401, 403, 500 |
| `POST /api/sponsors/rappels` | `Authorization: Bearer <CRON_SECRET>` | 200 `{ ok, notifications }`, 401, 500 |

`HEAD` : 405 sur les routes de logo, sur `GET /api/sponsors/pieces/[id]` et sur
`GET /api/sponsors/export` (ni export ni trace au journal). **À ajouter au planificateur** (une fois par jour, comme
les rappels du projet) :
`curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/sponsors/rappels`.
Une relance déjà due à la saisie est notifiée sans attendre.

## À dire aux écrans

- **Activité liée à un échange** : son titre et sa description sont visibles de toute la
  commission. Déconseiller d'y écrire un nom d'entreprise, et ne rien pré-remplir avec.
- **Validation d'un versement** : celui qui saisit la réception doit aussi joindre le
  justificatif, sinon un troisième compte est nécessaire (ni celui qui saisit la réception, ni
  celui qui ajoute ou retire une pièce ne valide). Déposer un justificatif avant toute
  réception compte comme une modification.
- **Pages publiques des sponsors** : à rendre à la demande (voir « Site public »). Une page
  construite à l'avance garderait un sponsor retiré.
- **Relances** : elles n'arrivent que si `POST /api/sponsors/rappels` est ajoutée au
  planificateur du serveur, directement ou par `POST /api/planificateur` (voir « Exploitation »
  dans `../README.md`).

## Logos

- JPEG, PNG ou WebP (pas de SVG), 5 Mo et 30 millions de pixels au plus ; type contrôlé sur
  le contenu, métadonnées supprimées, déclinaisons WebP (240, 480, 960 px, sans agrandir).
- Champ de fichier : `accept={ACCEPT_LOGO}`, taille `TAILLE_MAX_LOGO`, pris dans
  `validation/affichage.ts`. **Ne jamais importer `image.ts` côté navigateur** (`sharp`).
- `ImageLogo` = `{ src, srcSet, largeur, hauteur }` : `<img src srcSet sizes width height>`
  (`sizes` est à fournir par l'écran). La fiche ne donne que `aUnLogo` : l'adresse est
  `/api/sponsors/entreprises/<id>/logo`.
- `logoTresClair?: boolean` (`FicheEntreprise`, `SponsorAffichage`, `SponsorPublic`) : mesuré à
  l'envoi, jamais un motif de refus. `true` : logo à vraie transparence (au moins 5 % de pixels
  non opaques) dont au moins 98 % des pixels visibles sont presque blancs une fois posés sur
  blanc (trois composantes à 225 ou plus) : il serait invisible sur une plaque blanche. Un fond
  blanc opaque n'est pas signalé. Absent : non mesuré (logo ancien) ou pas de logo.

## Site public

```ts
import { lireSponsorsPublics } from "@/server/sponsors/public"; // pas une action
```

- Retour : `{ format: { code, libelle } | null, sponsors: { nom, logo, logoTresClair?, siteWeb, format }[] }[]`
  et rien d'autre. Sponsors `CONFIRME`, avec logo, non retirés ; sans publication.
- La page qui l'appelle doit être **rendue à chaque demande** (`export const dynamic =
  "force-dynamic"` ou `await connection()`) : les écritures ne rafraîchissent que `/admin`.
- Les logos publics sont en cache **7 jours** : après un retrait, la page ne les affiche
  plus, mais une copie déjà téléchargée peut subsister.
- Format `AUTRE` : libellé générique, jamais le libellé saisi.

## Import et export CSV

Import : point-virgule, UTF-8, ligne d'en-tête facultative, 12 colonnes dans cet ordre
(seule la première est obligatoire) : Raison sociale ; Nom public ; Secteur ; Site web ;
Adresse ; Origine (libellé ou code, vide = Démarchage) ; Notes ; Contact : nom ; prénoms ;
fonction ; e-mail ; téléphone. Une erreur : rien n'est créé. Un doublon de nom est signalé
dans `doublons`, sans rien modifier.

L'export (UTF-8 avec BOM, cellules neutralisées, aucun montant) ajoute Étape, Étape depuis,
Porteur, Format de partenariat et Relance due : **il ne se réimporte pas tel quel** (retirer
ces colonnes).

## Environnement

Aucune variable nouvelle. `CRON_SECRET` (existante, 32 caractères au moins) : sans elle, la
route des rappels refuse tout.
