# Site de la 45e Réunion Intervilles Rotary · Daloa 2028

Site construit avec Next.js, Prisma (SQLite) et Vitest.

## Prérequis

- Node.js 24
- npm 11

## Installation

1. Installer les dépendances : `npm install` (le client Prisma est généré au passage).
2. Copier `.env.example` vers `.env`.
3. Créer la base locale : `npm run db:migrate`.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Lancer le serveur de développement |
| `npm run build` | Construire l’application |
| `npm run start` | Lancer l’application construite |
| `npm run lint` | Vérifier le code avec ESLint |
| `npm run typecheck` | Vérifier les types TypeScript |
| `npm test` | Exécuter les tests (dossier `tests/`) |
| `npm run db:migrate` | Appliquer les migrations et en créer si le schéma a changé |
| `npm run db:generate` | Régénérer le client Prisma |

Après une modification de `prisma/schema.prisma`, lancer `npm run db:migrate` puis `npm run db:generate`.

## Adresse publique

`SITE_URL` est l’adresse publique du site (par exemple `https://exemple.org`, sans barre finale). Elle sert aux métadonnées, dont l’adresse de l’image de partage. À définir dans l’environnement au déploiement ; elle est lue à la compilation des pages statiques.

## Sources de marque

Les visuels originaux fournis (cartouche, affiches) sont dans `assets/sources-marque/` et ne sont pas servis par le site. `public/brand/` ne contient que les versions `.webp` allégées ; leurs fichiers `.json` de provenance sont aussi dans `assets/sources-marque/`.
