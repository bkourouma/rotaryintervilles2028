# Bibliothèque de documents du comité (serveur)

Documents **strictement privés** : aucune route publique, rien sous `public/`, aucune
publication sur le site. Tout accès exige la session d'un compte actif et repasse par
`droits.ts`, avec un objet relu en base. Les réglages « qui peut quoi » se changent dans
`droits.ts` (`REGLAGES`, `REGLAGES_GENERAUX`), nulle part ailleurs.

La lecture suit les droits **courants**, sans exception pour l'auteur : sorti de la
commission ou absent de la liste d'un document restreint, il ne le voit plus (listes,
téléchargement, corbeille compris). Un administrateur voit tout.

L'écriture aussi : l'auteur ne modifie son brouillon (fiche, nouvelle version, version
reprise, rangement, corbeille) et ne restaure son document que s'il peut encore déposer
dans l'espace (membre actuel de la commission, espace commun, ou administrateur). Sorti de
la commission, il peut au plus le lire, si la visibilité le permet.

Créer, renommer, déplacer et supprimer un dossier écrivent dans le journal d'audit
(`DOSSIER_DOCUMENT_…`), dans la même transaction.

## Variables d'environnement

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Base SQLite. |
| `SESSION_SECRET` | Signature des sessions (32 caractères au moins). |
| `STORAGE_DIR` | Dossier des fichiers, hors de `public/` et `.next/`. Vide : `./storage`. |

## Stockage

Fichiers sous un nom aléatoire dans `STORAGE_DIR`, contrôlés par
`src/server/projet/stockage` (25 Mo ; PDF, images, Office et OpenDocument sans macro,
TXT, CSV). `FichierDocument` porte nom d'origine, type, taille et SHA-256 ; restaurer une
version réutilise le même fichier. **Sauvegarder `STORAGE_DIR` avec la base.** Aucun
antivirus. Ne pas placer de `proxy.ts` devant `/api/documents` sans relever la taille de
corps admise (`proxyClientMaxBodySize`, 10 Mo par défaut).

## Conventions des actions et lectures

Retour : `{ ok: true, … } | { ok: false, erreurs }`, `erreurs` indexé par champ (`_global`
sinon). Erreurs communes : sans session « Accès refusé. » ; droit manquant « Vous n'avez
pas les droits nécessaires… » ; objet absent **ou invisible** « … introuvable. » ; saisie
invalide, par champ. Schémas zod exportés : `validation/{commun,documents,dossiers,lectures}.ts`.

`espace` vaut `"commun"` ou un identifiant de commission. Pagination : `page` (1),
`parPage` (25, 100 au plus) ; sortie paginée `{ elements, total, page, parPage, pages }`.

## Routes

Envois en `multipart/form-data`, un fichier dans le champ `fichier`. Réponse 201
`{ ok: true, id, numero }`, sinon `{ ok: false, erreurs }` : 400 (saisie, type, contenu),
401 (session), 403 (origine ou droit), 404 (document), 413 (plus de 25 Mo), 500.

| Route | Entrée | Droit |
| --- | --- | --- |
| `POST /api/documents` | `titre`, `espace`, `description?`, `dossierId?`, `visibilite?`, `etiquettes` (répété), `acces` (répété, RESTREINT seulement), `note?`, `fichier` | `peutDeposerAvecVisibilite` |
| `POST /api/documents/[id]/versions` | `note?`, `fichier` | `peutAjouterVersion` |
| `GET /api/documents/[id]?version=N` | version facultative (la dernière sinon) | `peutVoirDocument` |

Le document déposé est un **brouillon**, visibilité par défaut : COMITE (espace commun) ou
COMMISSION. Le téléchargement répond en pièce jointe (`nosniff`, `private, no-store`),
401 sans session, et le même 404 pour absent, interdit, en corbeille ou version inconnue.
Chaque téléchargement est journalisé.

## Actions (`actions/`, « use server »)

| Action | Entrée | Sortie | Droit, règles |
| --- | --- | --- | --- |
| `modifierDocument` | `{ id, titre?, description?, etiquettes? }` | `{ id }` | `peutModifierDocument` (jamais un document archivé) |
| `deplacerDocument` | `{ id, espace, dossierId?, visibilite? }` | `{ id }` | `peutDeplacerDocument` ; `visibilite` avec changement d'espace seulement ; sans `dossierId` : racine |
| `changerStatutDocument` | `{ id, statut }` | `{ id }` | `peutChangerStatutDocument` |
| `changerVisibiliteDocument` | `{ id, visibilite, acces? }` | `{ id }` | `peutChangerVisibilite` ; `acces` remplace la liste ; vidée hors RESTREINT |
| `restaurerVersion` | `{ documentId, numero, note? }` | `{ id, numero }` | `peutAjouterVersion` ; pas la version courante |
| `supprimerDocument` | `documentId` | `{ id }` | `peutSupprimerDocument` (corbeille, 30 jours) |
| `restaurerDocument` | `documentId` | `{ id }` | `peutRestaurerDocument`, dans les 30 jours |
| `purgerDocument` | `documentId` | `{ id, fichiersEffaces, fichiersNonEffaces }` | `peutPurgerDocument` : ADMINISTRATEUR, après 30 jours ; irréversible |
| `creerDossier` | `{ nom, espace, parentId? }` | `{ id }` | `peutModifierDossiers` ; nom unique au même endroit |
| `renommerDossier` | `{ id, nom }` | `{ id }` | idem |
| `deplacerDossier` | `{ id, espace, parentId? }` | `{ id }` | `peutDeplacerDossier` ; jamais de cycle ; le contenu suit |
| `supprimerDossier` | `dossierId` | `{ id }` | `peutSupprimerDossier` ; vide seulement |
| `lierDocument` | `{ documentId, type, cibleId }` | `{ id }` | voir la cible et `peutLierDocument` ; déjà lié : sans effet |
| `delierDocument` | idem | `{ documentId }` | `peutDelierDocument` |

`type` : `activite`, `compteRendu` ou `depense`. Un lien n'ouvre aucun droit. Une cible
close (compte rendu validé ; dépense validée, payée ou annulée) ne se lie ni ne se délie
plus : pour une dépense, le refus dit dans quel état elle est.

**Un document lié à une dépense est une simple référence, PAS un justificatif.** Seul le
justificatif en pièce jointe de la dépense compte pour l'approbation ; lier ou délier un
document n'annule aucune approbation. `lierDocument`, `delierDocument` et chaque élément
de `detailDocument.liens` rendent `libelle`, chaque document de `documentsLies` rend
`libelleLien` : « Document de référence (ne vaut pas justificatif) » pour une dépense,
« Document lié » sinon.

## Lectures (`actions/lectures.ts`)

| Lecture | Entrée | Sortie | Droit |
| --- | --- | --- | --- |
| `rechercherDocuments` | `{ texte?, espace?, dossierId? ("racine"), auteurId?, type? (extension), statut?, du?, au?, tri?, page?, parPage? }` | page de `ResumeDocument` | documents visibles seulement |
| `documentsRecents` | `{ nombre? }` (10, 50 au plus) | `{ documents }` | idem |
| `mesDocuments` | `{ page?, parPage? }` | page | déposés par le compte et encore visibles |
| `detailDocument` | `documentId` | `{ document }` : versions, liens visibles, `destinations`, `droits` ; `acces` si on peut changer la visibilité | `peutVoirDocument` |
| `documentsLies` | `{ type, cibleId }` | `{ documents }` avec `droits.delier` | voir la cible, puis documents visibles |
| `espacesDocuments` | aucune | `{ espaces }` avec compteurs et droits | session |
| `arborescenceDossiers` | `{ espace }` | `{ espace, documentsRacine, dossiers }` (liste à plat, `parentId`) | `peutVoirEspace` |
| `comptesNommables` | `{ espace }` | `{ comptes: [{ id, nom }] }` | pouvoir déposer en RESTREINT dans l'espace |
| `corbeilleDocuments` | `{ page?, parPage? }` | page (titre, dates, droits) | `filtreCorbeille` |
| `journalDocument` | `{ documentId, page?, parPage? }` | page d'événements | `peutVoirJournalDocument` ; après purge, journal général |
| `journalGeneralDocuments` | `{ page?, parPage? }` | page | ADMINISTRATEUR |

`tri` : `MODIFICATION` (défaut), `DEPOT`, `ANCIENNETE`, `TITRE`. `du` et `au` portent sur
la date de dépôt. Le texte ignore casse et accents et porte sur le titre, la description,
les étiquettes et le nom du fichier **courant** ; il est filtré en mémoire.

## Journal

`JournalDocument` : événement, compte, titre du moment. Conservé après la purge. La purge
n'est pas automatique.
