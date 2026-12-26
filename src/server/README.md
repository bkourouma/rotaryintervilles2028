# Couche serveur (`src/server`)

Contrat de la couche serveur pour les lots d'interface : parcours d'inscription, espace du comité, formulaires de contact et de partenariat.

Ce document décrit le code du lot 1 à la date du 25/12/2026. En cas d'écart, le code fait foi.

Dans les tableaux, « Oblig. » signifie champ requis.

---

## 1. Conventions

### Résultat et erreurs

```ts
type Erreurs = Record<string, string[]>;
type Resultat<T> = ({ ok: true } & T) | { ok: false; erreurs: Erreurs };
```

Source : `src/server/types.ts`.

| Point | Règle |
|---|---|
| Succès | `ok: true` plus les champs propres à l'action. |
| Échec | `ok: false` et `erreurs`. |
| Clé | Chemin du champ, séparé par des points, avec l'indice pour les tableaux : `payeur.email`, `participants.0.nom`. |
| `_global` | Erreur qui ne concerne aucun champ précis. |
| Message | Chaîne en français, affichable telle quelle. Les constantes sont exportées par leur module (ex. `INSCRIPTION_INTROUVABLE` dans `src/server/inscriptions/recherche.ts`). |
| Erreur métier | Renvoyée sous la clé indiquée par l'action, `_global` par défaut. |
| Erreur inattendue | Pour les actions passant par `executerAction` ou `commeMembre`/`commeAdministrateur` : `_global` avec « Une erreur est survenue. Veuillez réessayer dans quelques instants. » La cause est journalisée sans les données saisies. |

### Entrées

- Toutes les entrées sont `unknown` : objets JavaScript (ou chaîne, pour les actions de simulation). Pas de `FormData`. Le formulaire construit l'objet, l'action le valide.
- Cases à cocher : acceptent `"on"`, `"true"`, `""`, `"false"`, `null` ou absence. Absence ou `""` vaut `false`.
- `nombreDelegues` accepte une chaîne de chiffres ; chaîne vide = absent.
- Les champs inconnus sont retirés. Un montant envoyé par le client est ignoré.

### Montants

Calculés côté serveur uniquement :

- tarif de chaque formule, défini dans `src/content/formules.ts` et lu par `src/server/tarifs.ts` ;
- total d'un dossier = somme des tarifs de ses participants ;
- cotisation d'un club = `COTISATION_CLUB_FCFA`.

Le montant à régler est celui de la réponse de l'action (`montantTotalFcfa`, `montantFcfa`), jamais une valeur calculée par l'interface.

Montants d'un paiement (`Paiement`) :

- `montantFcfa` : montant demandé au payeur, copié du total de l'inscription au moment du paiement ;
- `montantRecuFcfa` : montant annoncé par le prestataire, renseigné quand il est exploitable (entier, XOF, au plus 100 000 000). `null` pour une déclaration, ou quand le montant est absent ou inexploitable ;
- `motifVerification` : raisons du passage à vérifier, lues par le comité seulement.

### Fichiers « use server »

Importer ces fonctions dans les composants (appel d'action serveur) :

| Fichier | Actions |
|---|---|
| `src/server/actions/inscription.ts` | `creerDossier`, `retrouverInscription`, `changerFormule` |
| `src/server/actions/club.ts` | `creerInscriptionClub` |
| `src/server/actions/paiement.ts` | `demarrerPaiement`, `declarerPaiement`, `obtenirPaiementSimule`, `confirmerPaiementSimule`, `refuserPaiementSimule` |
| `src/server/actions/messages.ts` | `envoyerMessageContact`, `envoyerDemandePartenariat` |
| `src/server/actions/session.ts` | `connecterComite`, `deconnecterComite` |
| `src/server/actions/comptes.ts` | `listerComptes`, `creerCompte`, `desactiverCompte`, `reactiverCompte`, `reinitialiserMotDePasse`, `changerMonMotDePasse`, `nomsDuComite` |
| `src/server/actions/admin.ts` | `listerDossiers`, `listerInscriptionsClub`, `detailDossier`, `detailInscriptionClub`, `listerPaiementsAVerifier`, `validerPaiement`, `refuserPaiement`, `reverifierPaiement`, `annulerParReference`, `statistiques`, `listerMessagesContact`, `listerDemandesPartenariat` |

Tout export de ces fichiers est un point d'entrée public.

`src/server/paiement/comite.ts` et `src/server/comptes/index.ts` ne sont pas des actions et ne vérifient aucun droit. Ne pas les importer depuis une page ou un composant.

### Validation partagée

`src/server/validation/` : modules purs, importables côté formulaire (`safeParse` pour pré-valider). L'action valide à nouveau.

| Fichier | Contenu |
|---|---|
| `commun.ts` | `texte(min, max)`, `emailSchema` (normalisé en minuscules), `telephoneSchema` (normalisé en `+…`, E.164), `facultatif`, `choix`, `caseACocherSchema`, `referenceSchema` |
| `constantes.ts` | Listes de valeurs (`QUALITES`, `CODES_FORMULE`, `MOYENS_PAIEMENT`, `ROLES_COMITE`, …) et libellés `LIBELLES_*` |
| `inscription.ts` | `dossierSchema`, `participantSchema`, `rechercheSchema`, `changementFormuleSchema`, `formuleAutorisee` |
| `club.ts` | `inscriptionClubSchema` |
| `messages.ts` | `contactSchema`, `partenariatSchema` |
| `paiement.ts` | `demarrerPaiementSchema`, `declarerPaiementSchema` |
| `comptes.ts` | `connexionSchema`, `creationCompteSchema`, `changementMotDePasseSchema`, `nouveauMotDePasseSchema`, `LONGUEUR_MIN_MOT_DE_PASSE` (12) |

Téléphone (`telephoneSchema`), tous pays :

- format E.164 : `+` suivi de l'indicatif et du numéro, 8 à 15 chiffres au total, indicatif ne commençant pas par 0 ; la valeur enregistrée est toujours `+…` ;
- un numéro étranger s'écrit avec `+` ou `00` et son indicatif (ex. `+33 6 00 00 00 00`) ;
- sans `+` ni `00`, le numéro est pris pour ivoirien : 10 chiffres, préfixe `225` ou `+225` (`00225` accepté) ; le +225 compte toujours exactement 10 chiffres après l'indicatif ;
- espaces, points, tirets et parenthèses ignorés ; pour un indicatif autre que 225, la forme « +33 (0)6… » est refusée ;
- le +225 est le défaut : un numéro sans indicatif est toujours ivoirien.

### Limitation de débit

Les actions publiques listées ci-dessous passent par `limiter` (`src/server/debit/index.ts`). Fenêtre glissante de 10 minutes, par client :

| Catégorie | Action | Seuil par client |
|---|---|---|
| `dossier` | `creerDossier` | 20 |
| `club` | `creerInscriptionClub` | 10 |
| `suivi` | `retrouverInscription` | 60 |
| `formule` | `changerFormule` | 30 |
| `contact` | `envoyerMessageContact` | 10 |
| `partenariat` | `envoyerDemandePartenariat` | 10 |
| `demarragePaiement` | `demarrerPaiement` | 30 |
| `declarationPaiement` | `declarerPaiement` | 20 |

Règles :

- Client : son adresse IPv4, ou le préfixe /64 de son adresse IPv6. L'adresse est lue dans la dernière valeur de `x-forwarded-for` (celle qu'ajoute le proxy).
- Adresse inconnue ou interne (127/8, 10/8, 172.16/12, 192.168/16, 169.254/16, ::1, fc00::/7, fe80::/10) : toutes ces requêtes partagent un seau unique, dont le seuil est 5 fois plus élevé (ex. 100 pour `dossier`).
- La validation de l'entrée a lieu avant le comptage : une entrée invalide ne consomme aucun quota. Un champ piège rempli (`siteWeb`) répond avant toute validation.
- Refus : la demande n'est pas exécutée et n'est pas comptée. Réponse `_global` : « Trop de demandes ont été envoyées depuis votre connexion. Veuillez patienter N minute(s) avant de réessayer. » (N arrondi à la minute supérieure).
- Limites : compteurs en mémoire, propres à chaque instance du serveur, remis à zéro au redémarrage. Au plus 10 000 compteurs : les expirés puis les plus anciens sont supprimés. Sans proxy qui écrit `x-forwarded-for`, un client peut changer son adresse et contourner le seuil. Hors requête (tests, scripts), rien n'est compté.
- Non concernés : la connexion du comité (quotas en base, section 2.5), le changement de mot de passe (section 2.5), les actions du comité, les simulations (développement seulement), la route de notification.

---

## 2. Actions

### 2.1 Inscription

#### `creerDossier(entree)`

| Champ | Oblig. | Règle |
|---|---|---|
| `type` | oui | `INDIVIDUELLE` ou `GROUPE` |
| `payeur` | oui | Objet : `nom` (2 à 80 car.), `prenoms` (2 à 120), `email`, `telephone` (tous oblig.) |
| `participants` | oui | Tableau de 1 à 50 éléments. `INDIVIDUELLE` : exactement 1. `GROUPE` : au moins 2. |
| `cleIdempotence` | non | 16 à 64 car. parmi `A-Z a-z 0-9 _ -` (un UUID convient). Vide = absente. |

Chaque élément de `participants` :

| Champ | Oblig. | Règle |
|---|---|---|
| `nom` | oui | 2 à 80 car. |
| `prenoms` | oui | 2 à 120 car. |
| `email` | oui | E-mail valide |
| `telephone` | oui | Téléphone, tous pays (section 1) |
| `qualite` | oui | `ROTARIEN`, `ROTARACTIEN`, `CONJOINT`, `INVITE` |
| `club` | oui | 2 à 120 car. |
| `fonctionClub` | non | 2 à 80 car. |
| `formule` | oui | `PACK_GALA`, `PACK_DEJEUNERS`, `SIMPLE`, `ROTARACT`. `ROTARACT` seulement si `qualite` = `ROTARACTIEN`. |
| `tailleTshirt` | oui | `XS`, `S`, `M`, `L`, `XL`, `XXL`, `XXXL` |
| `restrictionsAlimentaires` | non | 1 à 300 car. |
| `jourArrivee` | oui | `MERCREDI`, `JEUDI`, `VENDREDI`, `SAMEDI` |
| `modeTransport` | oui | `VOITURE_PERSONNELLE`, `CAR_DE_CLUB`, `TRANSPORT_EN_COMMUN`, `AUTRE` |
| `hebergement` | oui | `HOTEL_LA_GRACE`, `AUTRE_HOTEL`, `CHEZ_DES_PROCHES`, `NON_DECIDE` |
| `besoinNavette`, `sortieAgroforesterie`, `apresMidiBogats` | non | Booléens, `false` par défaut |

**Succès** :

```ts
{ ok: true, reference: "DAL-XXXXXXXX", montantTotalFcfa: number, statut: "EN_ATTENTE_PAIEMENT" }
```

La référence est `DAL-` suivi de 8 caractères sans ambiguïté. Un courriel de confirmation part au payeur ; son échec n'annule pas l'inscription.

**Envoi répété** : un second appel avec la même `cleIdempotence` et le même e-mail de payeur renvoie la même `reference`, sans créer de dossier ni de participants et sans renvoyer de courriel, y compris si les deux appels sont simultanés. Le montant et le statut renvoyés sont les valeurs actuelles. Le reste de la saisie est ignoré, même modifié : le formulaire tire une nouvelle clé quand la saisie change. Sans clé, chaque appel crée un dossier.

**Erreurs** :

| Clé | Cas |
|---|---|
| `type` | Valeur hors liste |
| `payeur`, `payeur.nom`, `payeur.prenoms`, `payeur.email`, `payeur.telephone` | Champ absent ou invalide |
| `participants` | Nombre de participants incorrect pour le type ; plus de 50 ; valeur non tableau |
| `participants.N.<champ>` | Règle du tableau ci-dessus (N = indice) |
| `participants.N.formule` | `ROTARACT` pour une qualité autre que `ROTARACTIEN` |
| `cleIdempotence` | Format invalide (`CLE_IDEMPOTENCE_INVALIDE`) |
| `_global` | Clé déjà utilisée avec une autre adresse e-mail (`CLE_IDEMPOTENCE_REFUSEE`) ; rien n'est révélé du dossier existant |
| `_global` | Seuil de débit atteint (section 1), ou erreur inattendue |

#### `retrouverInscription(entree)`

Entrée : `reference` (oblig., 1 à 20 car., mise en majuscules, espaces retirés ; préfixe `DAL-` ou `CLB-`) et `email` (oblig.).

**Succès** : `{ ok: true, ...VueInscription }`, selon `genre` :

| `genre` | Champs |
|---|---|
| `"dossier"` | `reference`, `type`, `payeurNom`, `payeurPrenoms`, `statut`, `montantTotalFcfa`, `participants`, `paiements` |
| `"club"` | `reference`, `nomClub`, `ville`, `contactNom`, `contactPrenoms`, `nombreDelegues`, `statut`, `montantFcfa`, `paiements` |

- `participants` : `id`, `nom`, `prenoms`, `qualite`, `formule`, `tarifFcfa`, `tailleTshirt`, `jourArrivee`, `modeTransport`, `hebergement`, `besoinNavette`, `sortieAgroforesterie`, `apresMidiBogats`. Ni e-mail ni téléphone.
- `paiements` : les 5 plus récents, avec `statut`, `moyen`, `referenceDeclaree`, `date`, `motifRefus`.
- `virementRequis` (dossier et club, facultatif) : présent et `true` quand le paiement en ligne actif refuse le montant (aussi rendu à la création du dossier et du club). L'écran propose alors `declarerPaiement` avec `moyen: "VIREMENT"`, si le statut est `EN_ATTENTE_PAIEMENT`. Absent sinon.

**Erreurs** :

| Clé | Cas |
|---|---|
| `reference`, `email` | Validation |
| `_global` | `INSCRIPTION_INTROUVABLE`. Même message si la référence ou l'e-mail ne correspond pas, ou si le préfixe est inconnu. |
| `_global` | Seuil de débit atteint (section 1) |

#### `changerFormule(entree)`

Entrée : `reference`, `email` (comme ci-dessus), `participantId` (oblig., 1 à 64 car.), `formule` (oblig., valeurs de `creerDossier`).

Règles et effets :

- possible seulement si le dossier est `EN_ATTENTE_PAIEMENT` ;
- tarif et formule du participant mis à jour, total recalculé ;
- paiements `INITIE` du dossier passés à `ANNULE` ;
- formule identique : succès, sans modification.

**Succès** : `{ ok: true, reference, montantTotalFcfa, statut }`.

**Erreurs** :

| Clé | Cas |
|---|---|
| `reference`, `email`, `participantId`, `formule` | Validation |
| `formule` | `ROTARACT` pour un participant non `ROTARACTIEN` |
| `participantId` | Participant absent du dossier |
| `_global` | `INSCRIPTION_INTROUVABLE` |
| `_global` | Inscription de club : `CLUB_SANS_FORMULE` |
| `_global` | Dossier `PAIEMENT_A_VERIFIER`, `PAYE` ou `ANNULE` : message propre au statut (`REFUS_CHANGEMENT`) |
| `_global` | Dossier modifié entre-temps (`DOSSIER_MODIFIE`) : actualiser puis réessayer |
| `_global` | Seuil de débit atteint (section 1), ou erreur inattendue |

### 2.2 Club

#### `creerInscriptionClub(entree)`

| Champ | Oblig. | Règle |
|---|---|---|
| `nomClub` | oui | 2 à 120 car. |
| `ville` | oui | 2 à 80 car. |
| `contact.nom` | oui | 2 à 80 car. |
| `contact.prenoms` | oui | 2 à 120 car. |
| `contact.fonction` | oui | 2 à 80 car. |
| `contact.email` | oui | E-mail valide |
| `contact.telephone` | oui | Téléphone, tous pays (section 1) |
| `nombreDelegues` | non | Entier de 1 à 500. Chaîne de chiffres acceptée ; vide = absent. |
| `cleIdempotence` | non | Comme pour `creerDossier`. |

**Succès** : `{ ok: true, reference: "CLB-XXXXXXXX", montantFcfa: COTISATION_CLUB_FCFA, statut: "EN_ATTENTE_PAIEMENT" }`. Courriel de confirmation envoyé au contact.

**Envoi répété** : même règle que `creerDossier`, sur l'e-mail du contact. Ni seconde inscription ni second courriel.

**Erreurs** :

| Clé | Cas |
|---|---|
| `nomClub`, `ville`, `contact`, `contact.*` | Validation |
| `nombreDelegues` | « Indiquez un nombre entier de délégués entre 1 et 500. » |
| `cleIdempotence` | Format invalide (`CLE_IDEMPOTENCE_INVALIDE`) |
| `_global` | Clé déjà utilisée avec une autre adresse de contact (`CLE_IDEMPOTENCE_REFUSEE`) ; rien n'est révélé de l'inscription existante |
| `_global` | Seuil de débit atteint (section 1), ou erreur inattendue |

### 2.3 Paiement

Une inscription passe « payée » sans intervention du comité seulement si le prestataire atteste un succès sans anomalie (section 4), ou si la simulation (développement et test) confirme le paiement. Toute autre somme passe par `A_VERIFIER` et attend la décision du comité.

#### `demarrerPaiement(entree)`

Entrée : `reference`, `email` (oblig.).

Effets :

- refusé si l'inscription n'est pas `EN_ATTENTE_PAIEMENT` ;
- un paiement en ligne `INITIE` est repris, jamais dupliqué : son état est relu chez le prestataire d'abord ;
- sinon, un nouveau paiement est ouvert.

**Succès** : `{ ok: true, reference, montantFcfa, etape, url? }`. Le nom du prestataire n'est pas renvoyé.

| `etape` | Action de l'interface | Champs en plus |
|---|---|---|
| `redirection` | Envoyer le navigateur vers `url` | `url` |
| `declaration` | Pas de paiement en ligne (prestataire `DECLARE`) : afficher le formulaire de `declarerPaiement` | aucun |
| `confirme` | Le paiement précédent a abouti : l'inscription est payée | aucun |
| `verification` | Une somme a été encaissée : le comité la vérifie | aucun |

**Erreurs** (`_global`, sauf mention) :

| Cas | Constante ou message |
|---|---|
| `reference`, `email` invalides | Validation |
| Inscription introuvable | `INSCRIPTION_INTROUVABLE` |
| Inscription `PAIEMENT_A_VERIFIER`, `PAYE` ou `ANNULE` | `REFUS_PAIEMENT[statut]` |
| Paiement en ligne réel, montant hors de 100 à 2 500 000 FCFA (règle `refuseEnLigne`, `paiement/plafond.ts`) | Message donnant les bornes et invitant à payer par virement. `retrouverInscription` le signale à l'avance par `virementRequis`. |
| Paiement précédent sans adresse depuis moins de 60 s | `PAIEMENT_EN_PREPARATION` |
| Prestataire injoignable, ouverture refusée, ou tentatives épuisées | `PAIEMENT_INDISPONIBLE` |
| Inscription modifiée pendant l'ouverture | `MONTANT_MODIFIE` : relancer le paiement |
| Seuil de débit atteint (section 1) | Message de la limitation |
| Erreur inattendue | `ERREUR_INATTENDUE` |

#### `declarerPaiement(entree)`

| Champ | Oblig. | Règle |
|---|---|---|
| `reference`, `email` | oui | Comme `demarrerPaiement` |
| `moyen` | oui | `ORANGE_MONEY`, `MTN`, `MOOV`, `WAVE`, `CARTE`, `VIREMENT` |
| `referenceTransaction` | oui | 4 à 64 car. : lettres, chiffres, espaces, et `. _ - / # :` |

Effets : crée un paiement `A_VERIFIER` ; l'inscription passe `PAIEMENT_A_VERIFIER`. Une référence déjà déclarée n'est pas refusée : le journal le signale, car un même versement peut couvrir plusieurs inscriptions.

**Succès** : `{ ok: true, reference, montantFcfa, statut: "PAIEMENT_A_VERIFIER" }`.

**Erreurs** :

| Clé | Cas |
|---|---|
| `moyen` | Hors liste, ou autre que `VIREMENT` quand un paiement en ligne réel est actif (`VIREMENT_SEULEMENT`) |
| `referenceTransaction` | Longueur ou caractères non admis |
| `_global` | `INSCRIPTION_INTROUVABLE` ; `REFUS_PAIEMENT[statut]` ; seuil de débit atteint (section 1) |
| `_global` | Erreur inattendue |

#### `obtenirPaiementSimule(ref)`

Entrée : chaîne brute `ref`, qui est le `transactionId` : 32 caractères hexadécimaux majuscules (`[0-9A-F]{32}`). Ce n'est pas un objet.

**Succès** : `{ ok: true, transactionId, reference, montantFcfa, statut }`.

**Erreurs** (`_global`) :

| Cas | Constante ou message |
|---|---|
| Format invalide, non-chaîne, ou transaction inconnue | « Ce paiement simulé est introuvable. » (`SIMULATION_INTROUVABLE`) |
| Prestataire actif différent de `SIMULATION` | `SIMULATION_INDISPONIBLE` |

#### `confirmerPaiementSimule(ref)`

Même entrée.

Effets : suit le chemin d'un succès réel, mêmes contrôles.

- sans anomalie : paiement `CONFIRME`, inscription `PAYE`, courriel de confirmation ;
- avec anomalie (ex. paiement déjà annulé) : paiement `A_VERIFIER`.

Rejouer l'appel ne change rien et n'envoie aucun second courriel.

**Succès** : `{ ok: true, transactionId, reference, montantFcfa, statut }`, avec le statut relu après l'opération.

**Erreurs** : `SIMULATION_INTROUVABLE`, `SIMULATION_INDISPONIBLE`, et `SIMULATION_TERMINEE` (« Ce paiement simulé est terminé. Relancez un paiement depuis votre inscription. ») si le paiement est `ECHOUE`.

#### `refuserPaiementSimule(ref)`

Effets : paiement `INITIE` passé à `ECHOUE`, motif « Paiement simulé refusé. ». L'inscription reste `EN_ATTENTE_PAIEMENT`.

**Succès** : même forme que `obtenirPaiementSimule`.

**Erreurs** : `SIMULATION_TERMINEE` si le paiement n'est ni `INITIE` ni `ECHOUE` ; `SIMULATION_INTROUVABLE` ; `SIMULATION_INDISPONIBLE`.

#### PaySecureHub : à lire avant toute bascule

L'adaptateur (`src/server/paiement/prestataires/paysecurehub.ts`) suit le guide d'intégration « Hub » du prestataire. Il n'a pas encore encaissé de paiement réel pour ce site : le prestataire n'a pas de bac à sable, le premier essai est donc un vrai paiement, à faire avec un petit montant.

Déroulé :

1. `demarrerPaiement` appelle `POST /api/payhub-ws/build-away` (en-têtes `ApiKey` et `MerchantId`) et renvoie au navigateur l'adresse de la page de paiement (`url`).
2. Le payeur règle sur la page du prestataire, qui le ramène sur `/inscription/paiement/retour?reference=…`.
3. Le prestataire notifie `POST /api/paiement/notification`. La notification n'est pas signée : seul `codePaiement` (notre identifiant de transaction, non devinable) en est retenu, et l'état est relu par `POST /api/airtime/status/transact` avec nos identifiants. Une transaction inconnue répond 200 sans rien faire ; un prestataire injoignable répond 503.

Comportement :

- seul `payments.state` fait foi : `SUCCESSFUL` confirme, tout état contenant `FAIL`, `CANCEL`, `REFUS`, `REJECT` ou `ABANDON` passe le paiement à `ECHOUE`, le reste (dont l'absence d'état) le laisse en cours. Un `code: 200` sans état ne confirme rien ;
- le montant comparé au total dû est `payments.amount`. S'il diffère, le paiement passe « à vérifier » et attend le comité ;
- un succès qui suit un échec de la même transaction est rattrapé (le prestataire annonce ce cas) ;
- le prestataire n'annonce pas l'expiration de son lien : un paiement resté en cours plus d'une heure est tenu pour expiré quand le payeur relance, et un nouveau lien est ouvert. Un succès tardif de l'ancien lien reste rapproché ;
- le téléphone du payeur n'est transmis que s'il s'agit d'un numéro ivoirien à dix chiffres ;
- si la notification se perd, l'état est relu quand le payeur relance le paiement, ou quand le comité clique « Revérifier ».

Points à vérifier au premier paiement réel :

1. `payments.amount` est-il le montant demandé, ou le montant frais compris ? Dans le second cas, tout paiement passerait « à vérifier ».
2. Le prestataire renvoie-t-il bien la notification à `Url_Callback` pour un succès comme pour un abandon ?
3. Délais : 15 s à l'ouverture, 7 s à la consultation.

#### CinetPay : à lire avant toute bascule

L'adaptateur (`src/server/paiement/prestataires/cinetpay.ts`) n'a jamais été testé avec un compte marchand réel. Il est écrit à partir de la lecture de SDK publics : ses formats, ses hôtes et ses délais doivent être confirmés en `sandbox` avant toute mise en ligne.

Comportement par défaut :

- la consultation d'état lit `status`, `amount`, `currency` et `transaction_id`. Les SDK publics lus ne montrent ni montant ni devise dans la consultation d'état (constat à confirmer avec l'API réelle) ;
- un succès dont le montant n'est pas communiqué passe « à vérifier » (`A_VERIFIER`, inscription `PAIEMENT_A_VERIFIER`) et attend le comité, sauf si `CINETPAY_ACCEPTER_SANS_MONTANT=oui` ;
- donc, tant que l'API ne renvoie pas de montant, tout succès passe « à vérifier » par défaut. Si elle en renvoie un, le succès est confirmé sans le comité quand il égale le total, sans autre anomalie (devise autre que XOF, inscription déjà payée ou annulée, paiement annulé) ;
- une notification `EN_COURS` ou `EXPIREE` ne change rien ; un échec (`FAILED`, `INSUFFICIENT_BALANCE`) passe le paiement à `ECHOUE`.

Points à vérifier avec le compte marchand :

1. Type de clés : authentification par `api_key` et `api_password` sur `POST /v1/oauth/login`, puis jeton porteur. La configuration refuse une clé `sk_test_` en `production`.
2. Hôte de l'API : `https://api.cinetpay.net` en `sandbox`, `https://api.cinetpay.co` en `production`.
3. Format de la notification : champs `notify_token` et `merchant_transaction_id`, lus en JSON ou en formulaire. Tout autre format répond 400 à CinetPay.
4. Réponses : valeurs de `status` (`SUCCESS`, `FAILED`, `INSUFFICIENT_BALANCE`, `EXPIRED`), `code` attendu à 100 pour un succès, présence de `amount` et `currency`, lien `payment_url` en HTTPS.
5. Délais : 15 s à l'ouverture, 7 s à la consultation (CinetPay attend moins de 10 s pour sa notification).

---

### 2.4 Messages

Champ piège `siteWeb` (commun aux deux formulaires) : si non vide, la réponse est `{ ok: true }` sans validation et sans enregistrement. Le champ doit être masqué côté formulaire.

#### `envoyerMessageContact(entree)`

| Champ | Oblig. | Règle |
|---|---|---|
| `nom` | oui | 2 à 80 car. |
| `prenoms` | oui | 2 à 120 car. |
| `email` | oui | E-mail valide |
| `telephone` | non | Téléphone, tous pays (section 1) |
| `sujet` | oui | 3 à 150 car. |
| `message` | oui | 10 à 3000 car. |
| `siteWeb` | non | Piège : doit rester vide |

**Succès** : `{ ok: true }`. **Erreurs** : clés des champs (validation) ; `_global` pour le seuil de débit (section 1) ou une erreur inattendue.

#### `envoyerDemandePartenariat(entree)`

| Champ | Oblig. | Règle |
|---|---|---|
| `organisation` | oui | 2 à 150 car. |
| `nomContact` | oui | 2 à 120 car. |
| `fonction` | non | 2 à 80 car. |
| `email` | oui | E-mail valide |
| `telephone` | oui | Téléphone, tous pays (section 1) |
| `formatInteret` | oui | `PARTENARIAT_EVENEMENT`, `TABLE_HONNEUR`, `STAND_VILLAGE`, `SOUTIEN_ACTION_INTERET_PUBLIC`, `AUTRE` |
| `message` | oui | 10 à 3000 car. |
| `siteWeb` | non | Piège, comme ci-dessus |

**Succès** : `{ ok: true }`. **Erreurs** : comme `envoyerMessageContact`.

### 2.5 Espace du comité

Comptes nominatifs : un compte par personne, identifié par son e-mail (normalisé en minuscules) et son mot de passe. Il n'existe plus de mot de passe partagé ni de variable `ADMIN_PASSWORD`. Le journal enregistre l'identifiant du compte qui agit.

Rôles (`ROLES_COMITE`) :

- `ADMINISTRATEUR` : tous les droits, dont la gestion des comptes ;
- `MEMBRE` : consultation et décisions sur les inscriptions et les paiements, changement de son propre mot de passe. Aucun accès à la gestion des comptes.

Le premier compte créé dans la base est toujours `ADMINISTRATEUR`, quel que soit le rôle demandé.

**Droits par action** :

| Action | Sans session | `MEMBRE` | `ADMINISTRATEUR` |
|---|---|---|---|
| `connecterComite`, `deconnecterComite` | oui | oui | oui |
| Actions de `admin.ts` (listes, détails, paiements, `reverifierPaiement`, annulation, statistiques, messages), hors demandes de partenariat | refusé | oui | oui |
| `listerDemandesPartenariat` | refusé | seulement habilité « sponsoring » | oui |
| `changerMonMotDePasse`, `nomsDuComite` | refusé | oui | oui |
| `listerComptes`, `creerCompte`, `desactiverCompte`, `reactiverCompte`, `reinitialiserMotDePasse` | refusé | refusé | oui |
| `GET /api/admin/export` | 401 | oui | oui |

Refus : sans session, `_global: ["Accès refusé."]` ; `MEMBRE` sur une action réservée, `_global: ["Cette opération est réservée aux administrateurs du comité."]`.

#### `connecterComite(entree)`

Entrée : `{ email, motDePasse }`.

- `email` : validé et normalisé en minuscules.
- `motDePasse` : chaîne de 1 à 1024 caractères, sans rognage : les espaces font partie du mot de passe.

**Succès** : `{ ok: true }`. Ouvre le cookie de session (8 h) et le cookie d'appareil (180 jours, lié à ce compte). Les noms de cookies sont préfixés `__Host-` en production.

Quotas, sur 15 minutes, stockés en base (table `TentativeConnexion`) :

- appareil déjà connu pour ce compte : seul quota, 5 tentatives ;
- sinon : par client (adresse connue et non interne) 5 tentatives ; par compte (e-mail saisie, existant ou non) 20 tentatives ; global 100 tentatives pour toutes les tentatives hors appareil connu.

Une tentative réussie est retirée du décompte : seuls les échecs restent comptés.

**Erreurs** :

| Clé | Cas |
|---|---|
| `email` | Absent ou invalide |
| `motDePasse` | Absent (« Ce champ est obligatoire. ») ; plus de 1024 caractères |
| `_global` | « Adresse e-mail ou mot de passe incorrect. » : compte inconnu, désactivé ou mot de passe faux. Même réponse, même calcul. |
| `_global` | « Trop de tentatives de connexion. Patientez 15 minutes avant de réessayer. » |
| `_global` | « La connexion à l'espace du comité est momentanément indisponible. Contactez l'administrateur du site. » : `SESSION_SECRET` absent ou de moins de 32 caractères, base indisponible, ou erreur inattendue |
| `_global` | Racine de l'entrée invalide (non-objet) |

Journal : `connexion.reussie`, `connexion.echouee` (sans l'adresse saisie), `connexion.bloquee`, `connexion.indisponible`. Ces trois derniers, en cas d'anomalie, ne sont consignés qu'une fois par fenêtre de 15 minutes.

#### `deconnecterComite()`

**Succès** : `{ ok: true }`, toujours. Efface le cookie de session et révoque son jeton côté serveur (table `SessionRevoquee`) : une copie du cookie est refusée partout, pages, actions, routes d'API et fichiers. Seule la session en cours est fermée ; les autres sessions du même compte restent ouvertes. Une seconde déconnexion est sans effet. Le cookie d'appareil reste, sans donner d'accès. Journal `deconnexion` si la session était identifiée.

Si la base refuse l'enregistrement, le cookie est tout de même effacé et la console signale « Session du comité fermée sans être révoquée » : une copie resterait valable jusqu'à son expiration. Changer ou réinitialiser le mot de passe du compte la coupe.

#### Comptes (`src/server/actions/comptes.ts`)

Règles du nouveau mot de passe (`nouveauMotDePasseSchema`) : au moins 12 caractères après rognage des espaces de bordure et normalisation NFC ; au plus 1024 ; aucun caractère de contrôle ni U+FFFD. Les espaces de bordure sont conservés dans le mot de passe. Il est haché (scrypt, sel propre à chaque compte).

`creerCompte({ email, nom, role?, motDePasse })` — administrateur seul.

- `nom` : 2 à 100 caractères. `role` : `ADMINISTRATEUR` ou `MEMBRE` ; absent = `MEMBRE`.
- Succès : `{ ok: true, id, role }`. Journal `COMPTE_CREE`.
- Erreurs : `email` « Un compte utilise déjà cette adresse e-mail. » ; clés de validation (`email`, `nom`, `role`, `motDePasse`) ; `_global` pour le refus d'accès.

`desactiverCompte(compteId)` / `reactiverCompte(compteId)` — administrateur seul.

- Désactivation : coupe aussitôt toutes les sessions du compte. Refusée pour le dernier administrateur actif (« Ce compte est le dernier administrateur actif : il ne peut pas être désactivé. »), pour un compte déjà désactivé ou introuvable.
- Réactivation : les anciennes sessions ne reviennent pas. Refusée si le compte est déjà actif.
- Succès : `{ ok: true }`. Journal `COMPTE_DESACTIVE` / `COMPTE_REACTIVE`. Erreur sur `compteId` si l'identifiant est mal formé ; sinon `_global`.

`reinitialiserMotDePasse(compteId, motDePasse)` — administrateur seul, pour le compte d'un autre.

- Remplace le mot de passe et coupe toutes les sessions du compte. Pas de limitation de débit.
- Refusé pour son propre compte : « Pour votre propre compte, utilisez le changement de mot de passe, qui demande l'ancien. ».
- Succès : `{ ok: true }`. Journal `COMPTE_MOT_DE_PASSE_REINITIALISE`. Erreurs : `compteId`, `motDePasse`, `_global`.

`changerMonMotDePasse({ ancienMotDePasse, nouveauMotDePasse })` — tout membre, pour son propre compte.

- Ancien mot de passe incorrect : `ancienMotDePasse` « L'ancien mot de passe est incorrect. ». Journal `COMPTE_ANCIEN_MOT_DE_PASSE_REFUSE`.
- Limite : 5 essais échoués par compte sur 15 minutes ; au-delà, `_global` « Trop de tentatives. Patientez 15 minutes avant de réessayer. ».
- Nouveau identique à l'ancien : `nouveauMotDePasse`, « Choisissez un mot de passe différent de l'ancien. ».
- Succès : `{ ok: true }`. Révoque toutes les sessions du compte, sauf la session en cours, qui est rouverte. Journal `COMPTE_MOT_DE_PASSE_CHANGE`.
- Compte modifié entre-temps : `_global` « Votre compte vient d'être modifié. Reconnectez-vous. ».

`listerComptes()` — administrateur seul. Renvoie `{ ok: true, comptes }` : `id`, `email`, `nom`, `role`, `actif`, `derniereConnexionLe`, `createdAt`. Jamais l'empreinte ni le sel. Comptes actifs d'abord, puis par nom.

`nomsDuComite()` — tout membre. Renvoie `{ ok: true, noms }` : nom de chaque compte par identifiant, comptes désactivés compris. Sert à afficher l'auteur d'une décision (`validePar`).

Un compte n'est jamais supprimé : son identifiant reste dans le journal et dans `Paiement.validePar`.

#### Créer un compte (commande)

```
npm run comite:creer-compte -- <email> "<nom>" [administrateur|membre]
```

- Arguments : e-mail, nom (2 à 100 caractères), rôle facultatif, insensible à la casse ; absent = `membre`. Pas d'option `--role` : sous PowerShell, npm l'intercepterait.
- Le mot de passe n'est jamais un argument. Au terminal : saisie masquée, demandée deux fois. Dans un tube : une seule ligne lue sur l'entrée standard, retour à la ligne final et marque d'ordre UTF-8 retirés.
- L'adresse est vérifiée avant la saisie du mot de passe.
- Prérequis : `DATABASE_URL` renseignée (sinon refus, pour ne pas écrire dans une autre base), et base migrée au préalable. Si la table manque, la commande indique `npx prisma migrate deploy`.
- Le premier compte est administrateur quel que soit le rôle demandé.
- Sortie : « Compte créé : <email>, rôle <Libellé>. ». Code de sortie 1 en cas d'erreur. Journal acteur `script:creer-compte`.

Recommandation pour le lot 5 : un compte créé avec un mot de passe initial doit inviter son titulaire à le changer dès la première connexion (action `changerMonMotDePasse`). Le code ne porte aucun indicateur de mot de passe initial : cette invitation est à construire dans l'interface.

#### Gardes (`src/server/auth/garde.ts`)

Voir section 5.

### 2.6 Admin (`src/server/actions/admin.ts`)

Règles communes :

- chaque action passe par `commeMembre` : tout membre connecté (`MEMBRE` ou `ADMINISTRATEUR`) ; sans session : `{ ok: false, erreurs: { _global: ["Accès refusé."] } }` ; exception : `listerDemandesPartenariat`, réservée aux administrateurs et aux habilités « sponsoring » ;
- listes : `page` entier ≥ 1 (défaut 1, erreur `page`), `parPage` de 1 à 100 (défaut 25, erreur `parPage`) ;
- liste renvoyée : `{ ok: true, elements, total, page, parPage, pages }` ;
- filtres texte `club` et `recherche` : 1 à 100 car., vide = absent.

| Action | Entrée | Succès | Erreurs |
|---|---|---|---|
| `listerDossiers(filtres?)` | `statut`, `formule`, `typeDossier`, `club`, `recherche`, `page`, `parPage` | Liste de dossiers : `id`, `reference`, `type`, `statut`, `payeurNom`, `payeurPrenoms`, `payeurEmail`, `payeurTelephone`, `montantTotalFcfa`, dates (`createdAt`, `payeLe`, `annuleLe`), `nombreParticipants`, `clubs` | Clés des filtres et de pagination |
| `listerInscriptionsClub(filtres?)` | `statut`, `club`, `recherche`, `page`, `parPage` | Liste d'inscriptions de club, plus récentes d'abord | Idem |
| `detailDossier(reference)` | `reference` | `{ dossier, journal }` : dossier avec participants (triés par nom), paiements (sans `urlPaiement` ni `empreinteJeton`, donc avec `montantRecuFcfa`, `motifVerification`, `validePar`), lignes d'audit | `reference` (validation) ; `_global` « Dossier introuvable. » |
| `detailInscriptionClub(reference)` | `reference` | `{ inscription, journal }` | `reference` ; `_global` « Inscription de club introuvable. » |
| `listerPaiementsAVerifier(pagination?)` | `page`, `parPage` | Liste de `PaiementAVerifier` : `id`, `prestataire`, `moyen`, `montantFcfa` (demandé), `montantRecuFcfa` (annoncé par le prestataire, `null` si inconnu), `motifVerification`, `referenceDeclaree`, `referencePrestataire`, `createdAt`, `cible` (`genre` `DOSSIER` ou `CLUB`, `reference`, `libelle`, `statut`, `montantAttenduFcfa`). Plus anciens d'abord. | `page`, `parPage` |
| `validerPaiement(paiementId)` | `paiementId` : 1 à 64 car., lettres, chiffres, `_`, `-` | `{ ok: true, reference }` | `paiementId` « Cet identifiant n'est pas valide. » ; `_global` : paiement introuvable, déjà traité, montant insuffisant ou montant reçu insuffisant pour une inscription ouverte, inscription modifiée entre-temps |
| `refuserPaiement(paiementId, motif?)` | `paiementId` ; `motif` facultatif, 1 à 500 car. | `{ ok: true, reference }` | `paiementId`, `motif` ; `_global` : introuvable, déjà traité, inscription modifiée |
| `reverifierPaiement(paiementId)` | `paiementId` | `{ ok: true, reference, statut }`, statut relu après application | `paiementId` ; `_global` : paiement introuvable ; paiement qui n'est plus `INITIE` ; prestataire autre que CinetPay ; CinetPay non configuré ; prestataire injoignable |
| `annulerParReference(reference, motif?)` | `reference` ; `motif` facultatif, 1 à 500 car. | `{ ok: true, reference }` | `reference`, `motif` ; `_global` : aucune inscription ; inscription payée (le remboursement doit être décidé par le comité) ; déjà annulée ; modifiée entre-temps |
| `statistiques()` | aucune | `participants` (avec `parFormule`), `dossiers`, `clubs`, `totalEncaisseFcfa`, `dontEncaisseSurAnnulesFcfa`. Les `total` excluent les annulés. | Aucune erreur métier |
| `listerMessagesContact(pagination?)` | `page`, `parPage` | Messages de contact, plus récents d'abord | `page`, `parPage` |
| `listerDemandesPartenariat(pagination?)` | `page`, `parPage` | Demandes de partenariat, plus récentes d'abord. Réservé aux administrateurs et aux habilités « sponsoring » (`sponsors/droits.ts`) | `page`, `parPage` ; `_global` « Vous n'avez pas les droits nécessaires pour effectuer cette opération. » |

Précisions :

- `validerPaiement` : refusé si l'inscription est ouverte et que le montant demandé est inférieur au total, ou que le montant reçu annoncé (`montantRecuFcfa`) est inférieur au total. La somme retenue est `montantRecuFcfa` quand il est connu, sinon le montant demandé ; un trop-perçu est journalisé.
- `validerPaiement` : si l'inscription est déjà payée ou annulée, le paiement est validé, la mention « remboursement à étudier » est journalisée, et aucun courriel ne part. Le courriel de confirmation n'est envoyé que si l'inscription ouverte a été soldée.
- `refuserPaiement` : le motif est visible du payeur. L'inscription repasse `EN_ATTENTE_PAIEMENT` s'il ne reste aucun paiement à vérifier.
- `reverifierPaiement` : relit l'état d'un paiement `INITIE` resté sans réponse (notification perdue). Un état `EXPIREE` passe le paiement à `ECHOUE` ; `EN_COURS` ne change rien. Journal `PAIEMENT_REVERIFIE`.
- `acteurNom` : dans le journal des détails (`detailDossier`, `detailInscriptionClub`), nom du membre du comité, ou `null` si l'acteur n'est pas un compte (payeur, prestataire, script). Le nom de `validePar` s'obtient par `nomsDuComite()`.
- Erreur inattendue (base indisponible, par exemple) : `{ ok: false, erreurs: { _global: [ERREUR_INATTENDUE] } }`, comme pour `executerAction`. Seuls le nom et le code de l'erreur sont journalisés, jamais son message ni sa pile.

---

## 3. Routes API

### `POST /api/paiement/notification`

Appelée par CinetPay en `POST`. `GET` et `HEAD` sont aussi exportés et répondent 200 sans effet. Les autres méthodes ne sont pas exportées.

- Entrée : corps JSON ou `application/x-www-form-urlencoded`, avec `notify_token` (jeton de notification) et `merchant_transaction_id` (identifiant de transaction).
- Le corps sert seulement à désigner la transaction et à authentifier la notification (jeton comparé à l'empreinte enregistrée). Statut et montant sont relus auprès de CinetPay (délai de 7 secondes).
- Le mode de stockage du jeton n'est pas décrit ici (voir « Points non documentés »).
- Réponse : corps vide, `Cache-Control: no-store`.

| Code | Cas |
|---|---|
| 200 | Notification traitée. Vaut aussi quand l'état reste « en cours » ou « expiré » : rien ne change. |
| 400 | Corps illisible, ou champs requis absents |
| 401 | Transaction inconnue ou jeton non valable (même réponse dans les deux cas) |
| 413 | Corps de plus de 20 000 (en-tête `Content-Length`, ou longueur du texte lu) |
| 503 | CinetPay non configuré, ou relecture de l'état impossible |
| 500 | Exception inattendue (seul son type est journalisé) |

`GET` et `HEAD` répondent 200 sans effet (contrôle d'accessibilité).

### `GET /api/admin/export`

Tout membre connecté (`MEMBRE` ou `ADMINISTRATEUR`).

| Paramètre | Oblig. | Règle |
|---|---|---|
| `type` | oui | `participants` ou `clubs` |
| `statut`, `club`, `recherche` | non | Pour les deux types |
| `formule`, `typeDossier` | non | Pour `participants` |
| `page`, `parPage` | non | Validés mais ignorés : l'export contient toutes les lignes retenues |

Pour `participants`, `formule` et `club` portent sur le participant ; les autres filtres portent sur le dossier.

| Code | Cas | Corps |
|---|---|---|
| 200 | Export | CSV : `Content-Disposition: attachment; filename="daloa2028-<type>-<AAAA-MM-JJ>.csv"`, UTF-8 avec BOM, séparateur `;`, fins de ligne CRLF |
| 401 | Pas de session | `{ ok: false, erreurs: { _global: ["Accès refusé."] } }` |
| 400 | `type` absent ou inconnu (clé `type`), ou filtre invalide (clé du filtre) | `{ ok: false, erreurs }` |
| 500 | Exception non interceptée par la route | — |

Une ligne `EXPORT_CSV` est écrite au journal avant l'envoi. Les valeurs libres (`club`, `recherche`) ne sont pas recopiées ; seul leur nom apparaît.

---

## 4. Statuts

### Dossier et inscription de club (`StatutDossier`)

| Statut | Sens |
|---|---|
| `EN_ATTENTE_PAIEMENT` | Statut initial. La formule peut encore changer. |
| `PAIEMENT_A_VERIFIER` | Un paiement attend la décision du comité. Formule figée. |
| `PAYE` | Payé. Aucune action du code ne le quitte. |
| `ANNULE` | Annulé. Aucune action du code ne le quitte. |

| De | Vers | Déclencheur |
|---|---|---|
| `EN_ATTENTE_PAIEMENT` | `PAIEMENT_A_VERIFIER` | `declarerPaiement` ; succès prestataire ou simulation avec anomalie |
| `EN_ATTENTE_PAIEMENT` | `PAYE` | Succès prestataire ou simulation sans anomalie ; `validerPaiement` si le montant couvre le total |
| `PAIEMENT_A_VERIFIER` | `PAYE` | `validerPaiement` ; succès prestataire ou simulation sans anomalie (cas limite, section 9) |
| `PAIEMENT_A_VERIFIER` | `EN_ATTENTE_PAIEMENT` | `refuserPaiement`, s'il ne reste aucun paiement à vérifier |
| `EN_ATTENTE_PAIEMENT`, `PAIEMENT_A_VERIFIER` | `ANNULE` | `annulerParReference` |

### Paiement (`StatutPaiement`)

| Statut | Sens |
|---|---|
| `INITIE` | Ouvert, en attente de l'issue. Au plus un par inscription. |
| `CONFIRME` | Encaissé et accepté |
| `A_VERIFIER` | Somme ou déclaration à trancher par le comité |
| `ECHOUE` | Refusé, expiré, interrompu, ou refusé par le comité. Motif lu par le payeur. |
| `ANNULE` | Remplacé par un nouveau démarrage, annulé par un changement de formule ou une annulation d'inscription |

| De | Vers | Déclencheur |
|---|---|---|
| `INITIE` | `CONFIRME` | Succès sans anomalie |
| `INITIE` | `A_VERIFIER` | Succès avec anomalie |
| `INITIE` | `ECHOUE` | Échec du prestataire ; lien expiré (constaté au démarrage ou par `reverifierPaiement`) ; délai de préparation dépassé ; refus de simulation |
| `INITIE` | `ANNULE` | Changement de formule ; annulation d'inscription ; nouveau démarrage |
| `ECHOUE` ou `ANNULE` | `CONFIRME` ou `A_VERIFIER` | Succès tardif du prestataire ou confirmation de simulation |
| `A_VERIFIER` | `CONFIRME` | `validerPaiement` |
| `A_VERIFIER` | `ECHOUE` | `refuserPaiement` (définitif) |

### Cas qui aboutissent à `A_VERIFIER`

Paiement :

1. Déclaration (`declarerPaiement`) : toujours.
2. Succès du prestataire ou de la simulation avec au moins une anomalie :
   - paiement annulé avant sa confirmation ;
   - inscription annulée ;
   - inscription déjà payée ;
   - montant du paiement différent du total actuel ;
   - montant encaissé différent du montant du paiement ;
   - montant communiqué par le prestataire inexploitable ;
   - montant non communiqué par le prestataire (sauf `CINETPAY_ACCEPTER_SANS_MONTANT=oui`) ;
   - devise différente de `XOF`.

   Dans ce cas, une inscription `EN_ATTENTE_PAIEMENT` passe `PAIEMENT_A_VERIFIER`, pour éviter un second paiement.

Ne changent rien : les notifications `EN_COURS` et `EXPIREE`, car l'argent peut encore arriver. `reverifierPaiement` passe en revanche un paiement `EXPIREE` à `ECHOUE`.

---

## 5. Pages à créer et gardes

| Page | Statut | Rôle et appels |
|---|---|---|
| `/inscription/paiement/simulation?ref=<transactionId>` | À créer | `ref` = 32 caractères hexadécimaux (`CHEMIN_SIMULATION`). Affiche le paiement simulé, avec des boutons confirmer et refuser. Appelle `obtenirPaiementSimule`, `confirmerPaiementSimule`, `refuserPaiementSimule`. Hors mode simulation, les actions renvoient `SIMULATION_INDISPONIBLE`. |
| `/inscription/paiement/retour?reference=<DAL-…\|CLB-…>&issue=succes\|echec` | À créer | Adresse envoyée à CinetPay comme `success_url` et `failed_url` (`CHEMIN_RETOUR`). La référence est encodée. Voir la décision ci-dessous. |

**Décision (page de retour)** : la page `/inscription/paiement/retour` demande de nouveau l'adresse e-mail du payeur, puis appelle `retrouverInscription({ reference, email })`. Il n'existe aucune lecture publique par identifiant de transaction ni par référence seule : l'URL ne porte donc aucune donnée personnelle, et la référence seule ne suffit pas à consulter une inscription. Le paramètre `issue` ne prouve rien : la page ne doit jamais annoncer un paiement réussi sur sa seule valeur. Le statut affiché est celui que `retrouverInscription` relit en base.

Garde des pages du comité (`src/server/auth/garde.ts`) :

| Fonction | Usage |
|---|---|
| `compteConnecte(): Promise<CompteConnecte \| null>` | Compte de la session, `{ acteur, role, nom }`. Relu en base à chaque appel : un compte désactivé, un mot de passe changé ou une session fermée coupe l'accès aussitôt. |
| `estAdminConnecte(): Promise<boolean>` | Pages et layouts : afficher ou refuser. Vrai pour tout membre connecté. |
| `requireAdmin(): Promise<CompteConnecte>` | Tout membre connecté, quel que soit son rôle (le nom est historique). Lève `AccesRefuseError` (`src/server/erreurs.ts`) sans session. |
| `requireAdministrateur(): Promise<CompteConnecte>` | Comme `requireAdmin`, mais lève `AccesRefuseError` avec « Cette opération est réservée aux administrateurs du comité. » pour un `MEMBRE`. |

Les actions de `admin.ts` passent par `commeMembre` ; celles de `comptes.ts` par `commeAdministrateur` ou `commeMembre`.

Pages existantes, dont le contenu n'est pas décrit ici : `src/app/admin/page.tsx`, `src/app/(site)/comite/page.tsx`, `src/app/inscription/page.tsx`, `src/app/inscription/club/page.tsx`.

---

## 6. Variables d'environnement

Source : `.env.example`, `src/server/auth/configuration.ts`, `src/server/paiement/configuration.ts`, `src/server/courriels/smtp.ts`, `src/server/communication/`, `src/server/projet/stockage/disque.ts`, `src/app/layout.tsx`.

| Nom | Rôle | Oblig. | Défaut |
|---|---|---|---|
| `DATABASE_URL` | Base SQLite (Prisma) | oui | `file:./dev.db` (exemple de `.env.example`) |
| `APP_URL` | URL publique : adresses de retour et de notification CinetPay, liens de suivi et de désabonnement des campagnes, lien vers l’espace du comité dans les courriels de rappel. HTTPS exigé en production. | oui si CinetPay ; oui pour un message d’information (liens de suivi et de désabonnement) ; non pour les rappels (sans lien) | `http://localhost:3000` (exemple) |
| `SITE_URL` | Adresse publique du site : métadonnées, plan du site et `robots.txt`. Lue à la compilation des pages statiques. | non | vide (pas de `metadataBase`) ; `http://localhost:3000` pour `robots.txt` et le plan du site |
| `STORAGE_DIR` | Dossier des pièces jointes de la gestion de projet, à sauvegarder avec la base. Refusé s’il est sous `public/` ou `.next/`. | non | `storage` (dossier `./storage`) |
| `SESSION_SECRET` | Secret de signature des sessions, 32 caractères au moins. Le changer déconnecte tous les membres. | oui pour le comité | vide (espace du comité indisponible) |
| `PAYMENT_PROVIDER` | `simulation`, `declare`, `paysecurehub` ou `cinetpay` | non | vide : `simulation` en développement et test, `declare` sinon. Valeur inconnue, ou `simulation` hors développement, ou prestataire mal configuré : repli avec avertissement en console. |
| `PAYSECUREHUB_API_KEY` | Clé API PaySecureHub | oui si `paysecurehub` | vide |
| `PAYSECUREHUB_MERCHANT_ID` | Identifiant marchand PaySecureHub | oui si `paysecurehub` | vide |
| `CINETPAY_API_KEY` | Identifiant marchand CinetPay | oui si `cinetpay` | vide |
| `CINETPAY_API_PASSWORD` | Mot de passe marchand CinetPay | oui si `cinetpay` | vide |
| `CINETPAY_ENVIRONNEMENT` | `sandbox` ou `production` | non | `sandbox`. `sandbox` refusé si `NODE_ENV=production` ; clé `sk_test_` refusée en `production`. |
| `CINETPAY_ACCEPTER_SANS_MONTANT` | `oui` : accepter un succès sans montant communiqué | non | `non` |
| `CRON_SECRET` | Jeton des routes planifiées (`/api/planificateur`, `/api/communication/file`, `/api/projet/rappels`, `/api/sponsors/rappels`) : 32 caractères au moins, sinon ces routes refusent tout (401). | oui pour les routes planifiées | vide : routes refusées |
| `SMTP_HOST` | Serveur d’envoi des courriels. Avec `SMTP_FROM`, active l’envoi SMTP ; sans l’un des deux, aucun courriel n’est envoyé (console seulement). | non | vide |
| `SMTP_PORT` | Port du serveur : 465 en TLS implicite, sinon STARTTLS. | non | `587` ; valeur invalide : `587` |
| `SMTP_USER` | Identifiant du compte d’envoi. | non | vide |
| `SMTP_PASSWORD` | Mot de passe du compte d’envoi. | non | vide |
| `SMTP_FROM` | Expéditeur affiché, par exemple `Nom affiché <adresse@example.org>`. | oui avec `SMTP_HOST` | vide |
| `DESABONNEMENT_SECRET` | Secret de signature des liens de désabonnement, 32 caractères au moins. À renseigner avant le premier envoi, puis ne plus le changer. | non (recommandé) | vide ou trop court : clé dérivée de `SESSION_SECRET` |
| `COMMUNICATION_TAILLE_LOT` | Nombre de messages traités à chaque passage de la file d’envoi, borné entre 1 et 100. Valeur non entière : valeur par défaut. | non | `20` |
| `WHATSAPP_PROVIDER` | `meta` active l’envoi automatique par l’API Cloud de Meta (adaptateur non testé avec un compte réel). Vide : seul l’envoi par lien, depuis le WhatsApp d’un membre du comité, est proposé. | non | vide (désactivé) |
| `WHATSAPP_TOKEN` | Jeton d’un utilisateur système Meta Business, pour l’envoi automatique. | oui si `meta` | vide : envoi automatique désactivé |
| `WHATSAPP_PHONE_NUMBER_ID` | Identifiant du numéro d’envoi (chiffres uniquement), pas le numéro lui-même. | oui si `meta` | vide : envoi automatique désactivé |
| `WHATSAPP_APP_SECRET` | Clé secrète de l’application Meta, qui authentifie les statuts de livraison reçus sur `/api/communication/whatsapp`. | non ; oui pour les statuts de livraison | vide : tous les statuts sont refusés |
| `WHATSAPP_VERIFY_TOKEN` | Jeton choisi par le comité, à recopier chez Meta lors de l’abonnement du webhook. 32 caractères au moins. | oui pour l’abonnement du webhook | vide ou trop court : enregistrement refusé |
| `WHATSAPP_API_VERSION` | Version de l’API Meta, au format `vN.N`. | non | `v27.0` ; format invalide : envoi automatique désactivé |
| `NODE_ENV` | Lu par le code : simulation seulement en `development` ou `test` ; en `production`, HTTPS exigé et sandbox interdit | fourni par l'environnement d'exécution, absent de `.env.example` | — |

---

## 7. Tester un paiement simulé

Prérequis :

1. Copier `.env.example` en `.env`. Renseigner `SESSION_SECRET` (32 caractères au moins) avec une valeur locale, à ne pas versionner. `PAYMENT_PROVIDER` vide ou égal à `simulation`.
2. Lancer `npm run db:migrate`, puis `npm run dev`. En développement, `NODE_ENV` vaut `development` et la simulation est permise.
3. Créer un compte administrateur : `npm run comite:creer-compte -- <email> "<nom>"`, puis saisir le mot de passe au terminal.

Les pages du parcours n'existent pas encore : les appels se font depuis un test ou un script qui importe les actions. Les actions du comité exigent une session : appeler d'abord `connecterComite({ email, motDePasse })` avec le compte créé.

Scénario 1, succès :

1. `creerDossier` (un participant, formule `SIMPLE`). Noter `reference` et l'e-mail du payeur.
2. `demarrerPaiement({ reference, email })` : attendu `etape: "redirection"`, `url` de la forme `/inscription/paiement/simulation?ref=<32 hex>`. Noter `ref`.
3. `obtenirPaiementSimule(ref)` : statut `INITIE`, montant égal au total du dossier.
4. `confirmerPaiementSimule(ref)` : statut `CONFIRME`.
5. `retrouverInscription({ reference, email })` : dossier `PAYE`, dernier paiement `CONFIRME`. Le courriel « Paiement confirmé » apparaît dans la console.
6. Rejouer `confirmerPaiementSimule(ref)` : même résultat, aucun nouveau courriel.

Scénario 2, refus :

1. Nouveau dossier, `demarrerPaiement`, puis `refuserPaiementSimule(ref)` : statut `ECHOUE`, motif « Paiement simulé refusé. ».
2. `confirmerPaiementSimule(ref)` : `SIMULATION_TERMINEE`.
3. `demarrerPaiement` à nouveau : nouveau `ref`. Le dossier est resté `EN_ATTENTE_PAIEMENT`.

Scénario 3, à vérifier :

1. Nouveau dossier, `demarrerPaiement`, noter `ref`.
2. `annulerParReference(reference)` : dossier `ANNULE`, paiement `ANNULE`.
3. `confirmerPaiementSimule(ref)` : paiement `A_VERIFIER` (anomalies : paiement annulé, inscription annulée).
4. `listerPaiementsAVerifier()` montre ce paiement. `validerPaiement(paiementId)` le valide, avec la mention « remboursement à étudier » au journal et sans courriel.

Scénario 4, changement de formule :

1. Nouveau dossier, `demarrerPaiement`, noter `ref`.
2. `changerFormule` : choisir une autre formule admise. Le paiement `INITIE` devient `ANNULE`.
3. `confirmerPaiementSimule(ref)` : paiement `A_VERIFIER`.

Pièges : `npm run start` ou tout environnement `NODE_ENV=production` refuse la simulation. Avec `PAYMENT_PROVIDER=declare`, `demarrerPaiement` renvoie `etape: "declaration"`.

---

## 8. Courriels

Modules : `src/server/courriels/` (`index.ts`, `gabarits.ts`, `gabaritsRappels.ts`, `mailer.ts`, `smtp.ts`).

- Déclenchement : à la création d'un dossier ou d'un club (« Inscription enregistrée : <référence> ») ; quand un paiement solde une inscription ouverte (« Paiement confirmé : <référence> »). Rien à la déclaration ni pour un paiement `A_VERIFIER`.
- Transport : SMTP (nodemailer, `smtp.ts`) dès que `SMTP_HOST` et `SMTP_FROM` sont renseignés ; sinon `mailerConsole`, rien n'est envoyé. `definirMailer` impose un autre transport (tests).
- Sans SMTP, les courriels d'inscription vont à la console :
  - En développement : le message complet (À, Sujet, corps) est écrit en console, adresse comprise.
  - En production : une seule ligne par courriel, indiquant son type, sans adresse ni contenu.
- Échec d'envoi : journalisé en console, sans interrompre l'action. En développement, avec la référence et l'erreur ; en production, seulement la classe de l'erreur, pour ne pas exposer une adresse.
- Envoi unique : pas de file d'attente ni de nouvel essai.

- Sans SMTP, les rappels du comité ne sont pas envoyés : ils sont comptés « différés » et partiront après configuration, s'ils sont encore pertinents (voir `projet/README.md`).

| Variable | Rôle |
|---|---|
| `SMTP_HOST` | Serveur. Obligatoire pour envoyer. |
| `SMTP_PORT` | 465 : TLS implicite ; sinon STARTTLS exigé (sauf serveur local). Vide ou invalide : 587. |
| `SMTP_USER`, `SMTP_PASSWORD` | Authentification. Si l'un manque, connexion sans authentification. |
| `SMTP_FROM` | Expéditeur affiché. Obligatoire pour envoyer. |

Délais d'attente : 10 s pour la connexion, la salutation du serveur, la résolution du nom et l'inactivité du socket ; 15 s au plus pour un envoi complet. Au-delà, l'envoi compte comme un échec et l'action continue. La connexion n'est pas interrompue par la borne de 15 s : un message signalé en échec peut encore partir, et un rappel repris peut alors arriver deux fois.

---

## 9. Avant la mise en production

Limites lues dans le code (commentaires) ou constatées à la lecture.

| Point | Constat | Source | Action |
|---|---|---|---|
| Limitation de débit en mémoire | Les actions publiques de la section 1 ont un seuil par client et par 10 minutes, tenu en mémoire : remis à zéro au redémarrage, propre à chaque instance. `retrouverInscription` reste énumérable, à 60 demandes par 10 minutes et par client. | `debit/index.ts`, `auth/appelant.ts` | Un seul processus, derrière un proxy qui écrit `x-forwarded-for`. Plusieurs instances : prévoir des compteurs partagés. |
| Base SQLite à une seule connexion | Les requêtes passent à tour de rôle : une transaction fait attendre toute la base. Dans une transaction, utiliser uniquement `tx` (un appel à `db` y est refusé) et ne placer ni courriel ni appel réseau. Le verrou ne s'étend pas d'un processus à l'autre. Un serveur de développement déjà lancé est à redémarrer une fois. | `verrou.ts`, `db.ts` | Une seule instance du serveur. |
| `x-forwarded-for` falsifiable | Sans proxy qui réécrit l'en-tête, un client peut changer son adresse, donc contourner les seuils et les quotas de connexion par adresse. | `auth/appelant.ts` | Exposer le site derrière un proxy. |
| Recherche admin en mémoire | Les dossiers retenus par les filtres exacts sont chargés, puis filtrés en mémoire. Convenable pour quelques milliers de dossiers. | `admin/recherche.ts`, `admin/dossiers.ts` | Colonne normalisée indexée au-delà. |
| Export sans pagination | `exporterParticipants` charge tous les dossiers, puis filtre. | `admin/export.ts` | Surveiller le volume. |
| CinetPay non éprouvé | Adaptateur jamais testé avec un compte réel. Formats, hôtes et délais à valider en `sandbox`. | `paiement/prestataires/cinetpay.ts` | Voir la section 2.3, « CinetPay : à lire avant toute bascule ». |
| Adresses de retour limitées | Chaque URL envoyée à CinetPay fait 120 caractères au plus. | `paiement/prestataires/cinetpay.ts` | Garder `APP_URL` court. |
| Simulation | Refusée hors `development` et `test`. | `paiement/configuration.ts` | Vérifier `NODE_ENV=production` et `PAYMENT_PROVIDER` au déploiement. |
| Déclaration et paiement en ligne simultanés | `declarerPaiement` n'annule pas les paiements `INITIE`. Un paiement en ligne encore ouvert peut aboutir après une déclaration : l'inscription passe `PAYE` pendant qu'un paiement déclaré reste `A_VERIFIER`. | `paiement/transitions.ts` (constat de lecture) | Trancher avant la mise en ligne. |
| Référence de transaction déjà utilisée | Signalée au journal, jamais refusée. | `paiement/transitions.ts` | Décision du comité. |
| Champ piège | Les formulaires doivent masquer `siteWeb`. | `actions/messages.ts` | Vérifier le rendu côté formulaire. |
| Espaces du mot de passe | Les espaces de bordure font partie du mot de passe. Ils ne comptent pas dans la longueur minimale, mais ne sont pas retirés. | `validation/comptes.ts` | Informer les membres du comité. |
| Courriels en console sans SMTP | Sans `SMTP_HOST` ou `SMTP_FROM` : en développement, adresses et contenu sont écrits en console ; en production, une ligne par courriel, sans adresse ni contenu. | `courriels/mailer.ts`, `courriels/index.ts` | Configurer le SMTP (section 8). |
| Mot de passe initial | Aucun indicateur ne force le changement d'un mot de passe initial. | `actions/comptes.ts` | Lot 5 : inviter au changement dès la première connexion. |

### Limites des comptes

- Copie de cookie : la session est valable jusqu'à 8 h. Chaque requête relit en base le compte et la liste des sessions fermées : une copie cesse d'être acceptée dès que le membre se déconnecte de cette session, que le compte est désactivé ou réactivé, ou que son mot de passe change ou est réinitialisé. La déconnexion ne ferme que la session en cours : en cas d'appareil perdu, changer le mot de passe, ce qui coupe toutes les autres. Se reconnecter sans s'être déconnecté ne révoque pas la session précédente. Changer `SESSION_SECRET` coupe toutes les sessions.
- Sessions fermées : `SessionRevoquee` ne garde que l'identifiant aléatoire du jeton et deux dates (enregistrement, et expiration fixée à 8 h après la déconnexion). Les lignes expirées sont supprimées à l'écriture, c'est-à-dire à la déconnexion suivante, sans tâche planifiée. Si cette table est absente ou illisible, aucun accès au comité n'est accordé : appliquer la migration avant de démarrer le site.
- Cookie d'appareil : valable 180 jours. Il ne donne aucun accès ; il sert seulement à réduire le quota de connexion.
- Pas de mot de passe oublié : aucune réinitialisation par e-mail. Un administrateur réinitialise le compte d'un autre membre ; un membre change le sien en donnant l'ancien. Un administrateur ne peut pas réinitialiser son propre compte. Si le mot de passe du seul administrateur est perdu, il faut créer un autre compte administrateur avec la commande, sous une adresse neuve : l'ancien compte reste en base.
- Pas de changement de rôle : aucune action ne modifie le rôle d'un compte existant. Un compte n'est jamais supprimé, et son adresse reste unique.
- Dernier administrateur : le dernier administrateur actif ne peut pas être désactivé.

---

## Exploitation

Rien ne part seul : un planificateur externe (cron du serveur) appelle ces routes par `POST`,
avec `Authorization: Bearer <CRON_SECRET>` (32 caractères au moins, sinon 401). Aucun
`proxy.ts` ni `middleware` ne s'interpose. La réponse ne contient que des nombres et le
message d'erreur fixe, jamais de cache.

| Route | Contenu | Fréquence |
|---|---|---|
| `POST /api/planificateur` | relances sponsors, puis rappels du projet, puis file de la communication | une fois par heure |
| `POST /api/communication/file` | file de la communication seule | toutes les 1 à 5 minutes, si des campagnes sont utilisées |

```sh
# CRON_SECRET : variable d'environnement, ici un exemple factice à ne pas réutiliser.
export CRON_SECRET="exemple-factice-a-remplacer-0000000000"
curl -sS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/planificateur
```

200 : `{ "ok": true, "relances": 0, "rappels": { … }, "file": { … } }`. 401 : secret absent,
trop court ou faux. 500 : une tâche au moins a échoué ; les autres ont été exécutées, et la
réponse porte `ok: false`, `erreurs`, `echecs` (nombre) et les bilans des tâches réussies (la
clé d'une tâche échouée manque). Le type de l'erreur est consigné en console, sans détail.
Avec `curl -f`, le corps d'un 500 n'est pas affiché ; préférer `--fail-with-body`.

| Tâche | Appels répétés | Limite par appel |
|---|---|---|
| Relances sponsors | sans doublon (une notification par porteur, échange et date) | toutes les relances dues |
| Rappels du projet | sans doublon ; chaque appel retente les courriels en échec (5 tentatives au plus, puis abandon) | 100 courriels tentés, arrêt après 3 échecs d'affilée |
| File de la communication | au plus un envoi par destinataire, même avec deux appels simultanés ; reprises après 5 puis 30 minutes (3 tentatives) | un lot : `COMMUNICATION_TAILLE_LOT` (20 par défaut, 100 au plus) |

Les échecs remis en file par `reprendreEchecsCampagne` sont traités au passage suivant du
planificateur (`POST /api/planificateur`, ou la route de la file seule), par lots.

Ne pas appeler `/api/planificateur` toutes les quelques minutes : les 5 tentatives d'un
rappel seraient épuisées pendant une courte panne SMTP. Les routes `/api/projet/rappels` et
`/api/sponsors/rappels` restent disponibles ; inutile de les planifier en plus.

---

## Points non documentés ici

- Le mode de stockage du jeton de notification (section 3, volontairement omis).
- Le contenu des pages existantes (section 5).
- La valeur par défaut de `DATABASE_URL` côté code : `src/server/db.ts` n'a pas été relu.
- Gestion de projet du comité (actions, lectures, routes, rappels) : `projet/README.md`.
- Bibliothèque de documents du comité : `documents/README.md`.
- Sponsors (actions, lectures, logos, routes, relances) : `sponsors/README.md`.
- Budget (recettes, prévisions, rapports, arrêtés) : `budget/README.md`.
- Communication (e-mail et WhatsApp) : `communication/README.md`.
- Profils des membres du comité : `profils/README.md`.
