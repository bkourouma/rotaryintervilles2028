# Site de la 45e Réunion Intervilles Rotary · Daloa 2028

Site construit avec Next.js, Prisma (SQLite) et Vitest.

## Prérequis

- Node.js 24
- npm 11

## Installation

1. Installer les dépendances : `npm install` (le client Prisma est généré au passage).
2. Copier `.env.example` vers `.env`.
3. Créer la base locale : `npm run db:migrate` (développement uniquement ; pour la mise en ligne, voir « Mise en ligne »).

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Lancer le serveur de développement |
| `npm run build` | Construire l’application |
| `npm run start` | Lancer l’application construite |
| `npm run lint` | Vérifier le code avec ESLint |
| `npm run typecheck` | Vérifier les types TypeScript |
| `npm test` | Exécuter les tests (dossier `tests/`) |
| `npm run db:migrate` | Appliquer les migrations et en créer si le schéma a changé (développement uniquement) |
| `npm run db:generate` | Régénérer le client Prisma |

En développement, après une modification de `prisma/schema.prisma`, lancer `npm run db:migrate` puis `npm run db:generate`.

## Mise en ligne

`npm run db:migrate` lance `prisma migrate dev` : il est réservé au développement et ne doit jamais être utilisé en production.

1. Appliquer les migrations avant de démarrer le nouveau code : `npx prisma migrate deploy`.
2. Démarrer l’application : `npm run build` puis `npm run start`.
3. Stockage persistant : la base SQLite (`DATABASE_URL`) et le dossier `STORAGE_DIR` doivent être conservés hors de ce qui est remplacé à chaque déploiement. Les sauvegarder ensemble, au même moment.
4. Premier compte administrateur : `npm run comite:creer-compte -- <email> "<nom>" administrateur`. Le mot de passe est demandé au terminal, jamais passé en argument ; `DATABASE_URL` doit être renseignée.
5. Planificateur externe : appeler `POST /api/planificateur` avec l’en-tête `Authorization: Bearer <CRON_SECRET>`, une fois par heure. Appeler aussi `POST /api/communication/file`, avec le même en-tête, toutes les 1 à 5 minutes si des campagnes sont utilisées.
6. Instance unique, en HTTPS : les limites de débit et le verrou de la base sont tenus en mémoire, par processus. HTTPS est exigé en production pour `APP_URL`.

Le détail des routes planifiées (réponses, limites, fréquences) est dans la section « Exploitation » de `src/server/README.md`. Les variables d’environnement sont décrites dans la section « Variables d’environnement » du même fichier.

## Adresse publique

`SITE_URL` est l’adresse publique du site (par exemple `https://exemple.org`, sans barre finale). Elle sert aux métadonnées, dont l’adresse de l’image de partage. À définir dans l’environnement au déploiement ; elle est lue à la compilation des pages statiques.

## Sources de marque

Les visuels originaux fournis (cartouche, affiches) sont dans `assets/sources-marque/` et ne sont pas servis par le site. `public/brand/` ne contient que les versions `.webp` allégées ; leurs fichiers `.json` de provenance sont aussi dans `assets/sources-marque/`.
