# Communication (e-mail et WhatsApp) : contrat du serveur

Aucune page ici : ce document s'adresse au lot qui construit les écrans.

## Règles communes

- Les actions (`actions/*.ts`, « use server ») renvoient
  `Resultat<T>` : `({ ok: true } & T) | { ok: false, erreurs }`, erreurs par champ ou `_global`.
- Session requise (compte actif), sauf `seDesabonner`. Sans session : « Accès refusé. ».
- Les schémas zod (`validation/*.ts`, `audiences/schemas.ts`) sont importables côté formulaire.
- `Page<T>` : `{ elements, total, page, parPage, pages }` ; entrée `{ page = 1, parPage = 25 }` (100 au plus).
- Les schémas des cibles et des campagnes sont stricts : un champ inconnu est refusé.

## Droits (`droits.ts`, `REGLAGES`)

| Opération | Qui |
| --- | --- |
| Écrire aux inscrits et aux clubs | administrateur, habilité « communication » |
| Écrire au comité | administrateur ; responsable, pour la cible « sa commission » seulement |
| Voir l'historique des campagnes au comité | tout compte actif (brouillons : auteur et qui peut l'envoyer) |
| Voir l'historique des inscrits et des clubs | administrateur, habilité |
| Voir les destinataires d'une campagne | qui la voit ET (en est l'auteur ou peut écrire à sa cible) |
| Gérer une campagne (modifier, lancer, essai, annuler, reprendre, liens) | qui peut écrire à sa cible |
| Modèles : lire | qui peut écrire à au moins une cible |
| Modèles : écrire ; désinscriptions : lister, désabonner un contact | administrateur, habilité |
| Rétablir un contact désabonné | administrateur |
| Export CSV | administrateur ou habilité, ET voit les destinataires |
| Habilitation « communication » | administrateur |

L'habilitation est la colonne `CompteComite.communication` ; appartenir à la commission
communication ne la donne pas.

## Actions et lectures

| Fichier › fonction | Entrée | Succès |
| --- | --- | --- |
| `audiences` › `apercuAudience` | `{ cible, canal, categorie, objet?, corps? }` | `{ nombreDestinataires, nombreEcartes, ecartesParMotif, echantillon: { cle, nomAffiche }[], empreinte? }` (échantillon : 100 au plus) |
| `audiences` › `apercuMessage` | `{ cible, canal, categorie, objet?, corps, destinataire? }` | `{ destinataire, rendu }` |
| `modeles` › `listerModeles()` | | `{ modeles: Modele[] }` (installe les modèles fournis à la première lecture) |
| `modeles` › `lireModele` | `id` | `{ modele }` |
| `modeles` › `creerModele` | `{ nom, canal, categorie, objet?, corps, modeleMetaNom?, modeleMetaLangue? }` | `{ id }` |
| `modeles` › `modifierModele` | idem + `id` (remplacement complet) | |
| `modeles` › `supprimerModele` | `id` (un modèle fourni ne se supprime pas) | |
| `modeles` › `initialiserModeles()` | | `{ crees }` |
| `campagnes` › `creerCampagne` | `{ nom, cible, modeleId?, canal?, categorie?, objet?, corps?, modeWhatsApp?, modeleMetaNom?, modeleMetaLangue? }` | `{ id }` |
| `campagnes` › `modifierCampagne` | `campagneId` + tout le contenu, sans `modeleId` (brouillon seulement) | `{ id }` |
| `campagnes` › `listerCampagnes` | `{ page?, parPage?, statut?, canal?, typeCible? }` | `Page<ResumeCampagne>` |
| `campagnes` › `lireCampagne` | `campagneId` | `{ campagne: DetailCampagne }` (statistiques, `droits: { gerer, voirDestinataires, exporter }`) |
| `campagnes` › `listerDestinatairesCampagne` | `{ campagneId, statut?, motifEcart?, page?, parPage? }` | `Page<LigneDestinataire>` |
| `envois` › `envoyerEssaiCampagne` | `campagneId` | `{ lien }` : lien wa.me (WhatsApp par lien), sinon `null` (envoyé) |
| `envois` › `lancerCampagne` | `{ campagneId, planifieeLe?, empreinte? }` (date future) | `{ statut, destinataires, ecartes }` |
| `envois` › `annulerCampagne` | `{ campagneId, motif? }` | |
| `envois` › `reprendreEchecsCampagne` | `{ campagneId, inclureIssuesInconnues? }` | `{ repris }` |
| `envois` › `produireLienWhatsApp` | `destinataireId` | `{ lien }` |
| `envois` › `marquerEnvoye` | `destinataireId` | |
| `envois` › `signalerNumeroInjoignable` | `destinataireId` | |
| `desinscriptions` › `listerDesinscriptions` | `{ page?, parPage? }` | `Page<{ email, telephone, desabonneLe }>` : une adresse OU un numéro par ligne, l'autre est `null` |
| `desinscriptions` › `desabonnerContact` | `{ contact }` : une adresse ou un numéro | |
| `desinscriptions` › `retablirContact` | `{ contact, motif }` | |
| `habilitations` › `accorderCommunication`, `retirerCommunication` | `compteId` | |
| `habilitations` › `listerHabilitesCommunication()` | | `{ comptes }` |
| `desabonnement` › `seDesabonner` (**publique**) | `jeton` | `{ message }`, le même pour tout jeton |

- `empreinte` : celle qu'`apercuAudience` a rendue pour le texte et la cible de la campagne
  (absente sans `corps`). Elle couvre le canal, la catégorie, l'objet, le corps et TOUTES les
  clés de destinataires ; pas les valeurs des variables. Différente de l'état recalculé dans la
  transaction : refus `_global` « Les destinataires ou le texte ont changé… », rien n'est
  écrit. Absente : aucun contrôle. Pour une planification, le contrôle a lieu à la
  planification seulement ; l'audience est refigée à l'échéance sans contrôle.
- Une campagne enregistrée en `INFORMATION` ne peut plus passer `PRATIQUE`
  (`modifierCampagne`, erreur sur `categorie`).
- WhatsApp par lien : `signalerNumeroInjoignable` (administrateur, habilité ou auteur, parmi
  ceux qui peuvent gérer la campagne) clôt la ligne : `statut` `ECHEC`, `erreur`
  `NUMERO_INJOIGNABLE` (libellé `LIBELLE_NUMERO_INJOIGNABLE`, `constantes.ts`, à afficher à la
  place de « Échec »). Aucune reprise : `reprendreEchecsCampagne` rend `repris: 0`.
  Il n'y a pas de réservation : deux membres peuvent ouvrir la même personne ; le second est
  prévenu au marquage (« Déjà marqué comme envoyé par un autre membre. », rien n'est réécrit).
  Le même geste répété par le même membre reste sans effet.
- `produireLienWhatsApp` : une ligne dont une variable manque passe `ECARTE` /
  `DONNEE_MANQUANTE`, avec un refus.
- Sans `modeleId`, `canal`, `categorie` et `corps` sont obligatoires. Un e-mail exige `objet`
  (200 caractères) ; corps : 4 000, comptés après conversion des retours à la ligne. `modeWhatsApp` : `LIEN` (défaut) ou `API`.
- `motif` d'annulation : 300 caractères. `motif` de rétablissement : obligatoire, de 3 à 300
  caractères, sans adresse ni numéro (il est conservé dans le journal). Sont aussi refusées les
  adresses déguisées (« [at] », « (.) », « arobase … point … ») et toute suite de 8 chiffres ou
  plus, les dates entières exceptées (voir plus bas).
- Essai : à soi-même (adresse de connexion, ou numéro WhatsApp puis téléphone de son profil),
  avec des valeurs d'exemple ; 5 par compte et par 10 minutes.
- `inclureIssuesInconnues` renvoie aussi des messages peut-être déjà partis : demander
  confirmation (risque de doublon).

## Audiences (`cible`)

Une liste vide ou absente ne filtre pas. `ouiNon` absent = indifférent : omettre une case
décochée.

- `{ type: "INSCRITS" }` : `destinataires` (`TOUS` défaut, `PARTICIPANTS`, `PAYEURS`),
  `statuts`, `typeDossier` (`INDIVIDUELLE`, `GROUPE`), `formules`, `qualites`, `club` (texte
  contenu), `joursArrivee`, `hebergements`, `besoinNavette`, `sortieAgroforesterie`,
  `apresMidiBogats`. Les valeurs sont celles de `@/server/validation/constantes`.
- `{ type: "CLUBS" }` : `statuts` (cotisation).
- `{ type: "COMITE", selection }` : `TOUS`, `COMMISSION` (+ `commission`), `RESPONSABLES`,
  `ROLE` (+ `role`). Comptes actifs.

`statuts` vide : tous sauf `ANNULE`, qui doit être demandé. Un filtre sur la personne retient
le payeur si l'un de ses participants est retenu. Dédoublonnage par adresse ou par numéro ;
l'attente de paiement est préférée.

**L'accord est personnel.** Pour une information, une fiche sans accord est écartée
(`SANS_ACCORD`) avant le dédoublonnage. Quand deux personnes partagent une adresse ou un
numéro, seule une fiche consentante peut être retenue : le message porte son nom et ses
variables ; les autres consentantes sont des `DOUBLON`.

Payeur et participant d'un même dossier ne font **qu'une fiche** que si le nom, les prénoms
(comparés séparément, sans la casse, les accents ni les espaces en trop), l'adresse ET le
numéro sont identiques, et si leurs accords sont égaux. Sinon ce sont deux fiches, chacune
avec son contact et son accord : deux accords ne se combinent jamais. Toute fiche figure dans
les destinataires ou dans les écartés, avec son motif. Une même personne inscrite avec deux
adresses (ou deux numéros) reçoit donc un message pratique sur chacun.

**Le désabonnement vaut pour le moyen de contact qui a reçu le message** : lien reçu par
e-mail, l'adresse ; lien reçu par WhatsApp, le numéro ET l'adresse de la fiche si elle en a
une. Il est enregistré par valeur (adresse en minuscules, numéro E.164), indépendamment des
fiches, et s'applique à toutes les cibles et aux deux canaux : une fiche dont l'adresse OU le
numéro est désabonné est écartée. Après un désabonnement par e-mail, une autre fiche
consentante, d'une autre adresse mais du même numéro, reste joignable par WhatsApp. La
préférence « courriels » d'un compte du comité n'écarte, elle, que ce compte.

Contrôle à trois endroits : calcul de l'audience, production de chaque lien WhatsApp,
traitement de chaque ligne de la file. Une ligne figée avant le désabonnement (ou avant que
le membre du comité coupe ses courriels) passe `ECARTE` / `DESABONNE`. Les messages PRATIQUES
ne sont pas concernés.

Aux deux derniers endroits, et pour **toutes** les catégories, un membre du comité dont le
compte a été désactivé depuis le lancement est écarté (`COMPTE_DESACTIVE`).

**Le désabonnement est durable.** Le formulaire d'inscription est public : n'importe qui peut y
saisir le contact d'un tiers. Une nouvelle inscription, même avec l'accord coché, par la
personne ou par un payeur, ne lève donc rien : l'accord est enregistré sur la fiche, mais le
désabonnement prime. Deux actions, réservées au comité, portent chacune sur UNE adresse ou UN
numéro (normalisé : « 07 00 00 00 00 » et « +225 07 00 00 00 00 » sont le même) :

- `desabonnerContact` : à la demande de la personne, par exemple après un « STOP » reçu sur
  WhatsApp. Sans effet si le contact est déjà désabonné. Journal : `CONTACT_DESABONNE`.
- `retablirContact` : la seule voie de retour, y compris pour un membre du comité, à la demande
  de la personne. Ne rétablit que ce contact et ne crée aucun accord : seules les fiches qui
  en ont un, et dont aucun autre contact n'est désabonné, redeviennent joignables. Journal :
  `CONTACT_RETABLI`, avec le motif.

Le journal dit qui et quand ; il désigne le contact par son identifiant technique
(`ContactCommunication.id`), jamais par l'adresse ou le numéro. Un ancien lien de
désabonnement reste valable après un rétablissement : s'il est de nouveau utilisé, le contact
est de nouveau désabonné. Le refus l'emporte toujours.

Motifs d'écart : `SANS_ACCORD`, `DESABONNE` (catégorie INFORMATION seulement),
`CONTACT_MANQUANT`, `CONTACT_INVALIDE`, `DOUBLON`, `DONNEE_MANQUANTE` (la fiche laisse alors
la place à une autre du même contact), `COMPTE_DESACTIVE` (jamais dans un aperçu : l'audience
ne retient que des comptes actifs). Une fiche qui a donné son accord et dont le contact est
désabonné est `DESABONNE`, pas `SANS_ACCORD`. Au comité, un e-mail
d'information écarte aussi (`DESABONNE`) qui a coupé les courriels dans ses préférences.

## Variables de message

`{{prenom}}`, `{{nom}}`, `{{reference}}`, `{{formule}}`, `{{montantDu}}`,
`{{statutPaiement}}`, `{{club}}`, `{{lienSuivi}}`, `{{lienDesabonnement}}` (libellés :
`modeles/variables.ts`). Une variable sans valeur pour un destinataire l'écarte
(`DONNEE_MANQUANTE`) :

- comité : `prenom` et `nom` seulement (`nom` vient du profil ; sans profil, `prenom` est le
  nom du compte et `nom` manque) ;
- clubs : pas de `formule` ;
- `montantDu` : seulement au statut `EN_ATTENTE_PAIEMENT` (et, dans un groupe, pour le payeur
  seulement) ;
- `lienSuivi` : `APP_URL` + `/inscription/suivi` ; exige `APP_URL` ;
- `lienDesabonnement` : réservé à INFORMATION ; ajouté d'office à la fin s'il n'y figure pas,
  sur les deux canaux, y compris pour un destinataire WhatsApp sans adresse.
  Obligatoire dans le corps pour WhatsApp par API.

## Statuts

- Campagne : `BROUILLON` → `PLANIFIEE` → `EN_COURS` → `TERMINEE` ; `ANNULEE` depuis les trois
  premiers. Une planifiée dont l'auteur n'a plus le droit, ou devenue impossible, est annulée
  avec son motif.
- Destinataire : `EN_ATTENTE`, `ENVOYE`, `ECHEC`, `ECARTE`, `A_ENVOYER`, `MARQUE_ENVOYE`,
  `ANNULE`. À l'annulation d'une campagne, les lignes `EN_ATTENTE` et `A_ENVOYER` passent
  `ANNULE`. Une ligne en cours d'envoi à ce moment finit `ENVOYE` ou `ECHEC` ; si elle devait
  revenir en attente (échec temporaire) ou si sa réservation expire, elle passe `ANNULE` et
  n'est jamais renvoyée (après expiration, `erreur` garde `ISSUE_INCONNUE` : le message est
  peut-être parti). `statistiques.issuesInconnues` compte ces lignes, en `ECHEC` ou `ANNULE`.
- Livraison (API WhatsApp) : `ENVOYE`, `DISTRIBUE`, `LU`, `ECHEC`.

Libellés français dans `constantes.ts`. L'audience et les valeurs des variables sont figées
au lancement (à l'échéance pour une planifiée).

## Routes

- `GET /api/communication/export?campagneId=` : CSV avec coordonnées, journalisé. 401, 403,
  404, 500.
- `POST /api/communication/file` : file d'envoi (voir ci-dessous).
- `GET|POST /api/communication/whatsapp` : webhook de Meta (jeton à l'abonnement, signature
  ensuite).

## La file et le planificateur

`lancerCampagne` traite un premier lot, sans prendre de nouvelle ligne après 10 secondes
environ ; le reste, les reprises (3 tentatives au plus, après 5 puis 30 minutes) et **les envois planifiés** dépendent d'un planificateur externe :

```sh
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/communication/file
```

Toutes les 1 à 5 minutes. Débit : `COMMUNICATION_TAILLE_LOT` (20 par défaut, 100 au plus) par
appel. Réponse 200 : `{ ok, lancees, annulees, traites, envoyes, reportes, echecs, ecartes,
expirees }` ; 401 sans `CRON_SECRET` valide ; 500. Sans planificateur, rien de planifié ne part.

## Variables d'environnement (`.env.example`)

| Variable | Rôle |
| --- | --- |
| `APP_URL` | **Obligatoire** pour les liens de suivi et de désabonnement. Sans elle, un message d'information ne peut pas être lancé. |
| `DESABONNEMENT_SECRET` | Signature des liens (32 caractères). À défaut, dérivée de `SESSION_SECRET`. Le fixer avant le premier envoi. |
| `CRON_SECRET` | Route de la file (32 caractères). |
| `COMMUNICATION_TAILLE_LOT` | Taille d'un lot. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Envoi des e-mails. |
| `WHATSAPP_PROVIDER`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_API_VERSION` | API WhatsApp. |

## Activer l'envoi des e-mails

Renseigner `SMTP_HOST` et `SMTP_FROM` (et le reste du compte d'envoi), `APP_URL`,
`DESABONNEMENT_SECRET`, `CRON_SECRET`, puis le planificateur ; régler la taille du lot sur le
débit admis par le serveur ; faire un essai à soi-même. Sans SMTP : en développement, les
messages vont à la console et les lignes passent `ENVOYE` ; en production, le lancement d'un
e-mail est refusé (« compte d'envoi non configuré ») et les lignes en cours attendent.

## Activer l'API WhatsApp

Sans les clés, seul l'envoi par lien fonctionne (`API` est refusé au lancement).

1. Chez Meta : une application, un numéro d'envoi, un moyen de paiement.
2. Des modèles approuvés. Leurs variables `{{1}}`, `{{2}}`… suivent l'ordre des variables du
   corps du message de la campagne (une variable répétée compte à chaque fois). Seul ce texte
   approuvé part, avec ces valeurs : le corps saisi doit lui correspondre. Pour une
   information, le modèle comporte la variable du lien de désabonnement. Ni en-tête ni bouton
   à paramètres.
3. Un utilisateur système et son jeton (`whatsapp_business_messaging`,
   `whatsapp_business_management`, `business_management`).
4. Variables : `WHATSAPP_PROVIDER=meta`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
   `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`.
5. Webhook `https://<site>/api/communication/whatsapp`, avec le même jeton de vérification,
   abonné au champ `messages`.
6. Un essai à soi-même.

Limites : **jamais testé contre Meta en réel** ; la signature est vérifiée sur les octets
bruts, ce que la documentation ne confirme pas (à vérifier avec une notification accentuée) ;
version d'API à revoir avant février 2028 (`WHATSAPP_API_VERSION`) ; le motif d'un échec de
livraison n'est pas conservé ; un jeton expiré met les lignes en échec une à une, à reprendre
après correction.

## À dire aux écrans

- **Page publique `/desabonnement?jeton=…`** (à créer : les liens y mènent). Elle doit
  exister **avant tout envoi réel d'un message d'information** et n'agir **qu'au clic** :
  appeler `seDesabonner` sur ce clic, jamais à l'affichage (les messageries ouvrent les liens
  d'avance) ; afficher `message`.
- La page `/comite` doit être **rendue à la demande** (jamais figée à la construction) : un
  profil masqué doit disparaître.
- Les photos s'affichent **sans l'optimiseur d'images** (`<img>`, ou `unoptimized` avec
  `next/image`).
- L'accord aux informations est personnel ; le dire à l'auteur quand une adresse ou un numéro
  est partagé (voir « Audiences »).
- Liste des désinscriptions : adresses et numéros, à afficher sans jamais les mettre dans une
  URL. « Désabonner un contact » est offert aux habilités et aux administrateurs.
  « Rétablir », sur chaque ligne, n'est offert **qu'aux administrateurs**, avec une demande de
  confirmation et le motif (la demande de la personne, sans adresse ni numéro). Dire que seul
  ce contact est rétabli : après un désabonnement par WhatsApp, le numéro et l'adresse sont
  deux lignes.
- Lien de suivi : `/inscription/suivi`.
- **Formulaire d'inscription** : case facultative `accordInformation`, **non cochée par
  défaut**, pour le payeur, chaque participant et le contact d'un club (`payeur`,
  `participants[]`, `contact`). Dans un groupe, c'est le payeur qui la coche pour les
  participants. Sans elle, personne ne reçoit les messages d'information. La cocher ne
  réabonne pas un contact désabonné ; ne pas l'afficher à la personne qui s'inscrit, qui n'est
  peut-être pas celle du contact.
- Rappel de paiement : présélectionner le statut « en attente »
  (`statuts: ["EN_ATTENTE_PAIEMENT"]`). Un message qui utilise `{{montantDu}}` revérifie
  le statut juste avant chaque envoi ou lien WhatsApp : s'il n'est plus en attente, la ligne est
  écartée (`DONNEE_MANQUANTE`). Le montant affiché reste celui du lancement.
- Les passages « [à compléter : …] » bloquent le lancement : les signaler avant.
- Catégorie PRATIQUE : envoyée **sans accord** et malgré un désabonnement ; l'écran doit le
  dire à l'auteur.

## Limites connues

- Essais et désabonnements (30 par adresse et par 10 minutes) : compteurs en mémoire.
- E-mails sans en-tête `List-Unsubscribe` ; les rebonds ne sont pas suivis.
- Un envoi dont l'issue est inconnue (`ISSUE_INCONNUE…`) n'est jamais renvoyé sans demande
  explicite.
- Un désabonnement reçu par e-mail vaut pour l'adresse, pas pour le numéro de la même
  personne : inscrite aussi avec une autre adresse, elle peut encore recevoir nos informations
  sur cette adresse et par WhatsApp.
- Un désabonnement reçu par WhatsApp vaut pour le numéro et pour l'adresse de la fiche. Il
  s'applique donc à toutes les fiches qui partagent ce numéro, par exemple une famille.
- Un message pratique part sur chaque contact distinct d'une même personne : inscrite avec deux
  adresses, elle le reçoit deux fois.
- Une réponse « STOP » envoyée sur WhatsApp n'est pas interprétée par le site : la traiter à la
  main, avec « désabonner un contact ».
- Le filtre du motif de rétablissement n'est qu'un garde-fou. Il laisse passer les chiffres
  écrits en mots ou coupés par des lettres, les autres lettres prises pour des chiffres (« l »,
  « I »), les adresses autrement déguisées (« eve-at-example-dot-test », lettres espacées,
  « chez »), un domaine seul et un nom ou un identifiant de messagerie.
- Il admet les dates entières « JJ/MM/AAAA », « JJ-MM-AAAA » et « JJ.MM.AAAA » (années 19xx et
  20xx), seules ou voisines. Un numéro écrit exactement sous cette forme passe donc aussi.
- Les chiffres que ne séparent que des espaces, des signes (dont « & », « # », « * », « _ »,
  « | ») ou des émojis (touches « 0️⃣ » comprises) forment une seule suite.
- Après une date, un nombre de 1 ou 2 chiffres est tenu pour isolé s'il est précédé d'une
  virgule ou d'un point-virgule et suivi d'une espace puis d'un mot : « le 12/03/2026,
  2 messages » passe, « 12/03/2026, 11 » non.
- Il refuse à tort : une date autrement écrite (« 1/3/2026 », « 2026-03-12 ») quand elle atteint
  8 chiffres, une date suivie d'un autre nombre non isolé au sens ci-dessus (une heure, par exemple :
  « 12/03/2026 14 »),
  deux années qui se suivent (« 2026 2027 »), un montant ou une référence de 8 chiffres ou plus,
  et une phrase où « at », « arobase » ou « @ » précède un mot puis « point », « dot » ou un point
  et un autre mot.
