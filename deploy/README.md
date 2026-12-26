# Déploiement

Le site tourne sur le serveur dans un conteneur Docker, derrière le nginx du serveur, à l'adresse
https://rotaryintervilles2028.org.

## Ce qui se passe à chaque fusion sur `main`

Le workflow `.github/workflows/ci-cd.yml` :

1. contrôle le code (lint, typage, tests, construction) ;
2. construit l'image et la pousse sur GHCR (`ghcr.io/bkourouma/rotaryintervilles2028`) ;
3. se connecte au serveur par SSH, copie la base, remplace le conteneur, vérifie que le site répond ;
4. revient à la version et à la base précédentes si la nouvelle ne répond pas.

Les migrations de la base passent au démarrage du conteneur, avant le code.

Une demande de fusion vers `main` ne lance que les contrôles.

## Secrets du dépôt GitHub

| Secret | Contenu |
| --- | --- |
| `VPS_HOST` | adresse du serveur |
| `VPS_USER` | compte de déploiement |
| `VPS_SSH_KEY` | clé privée SSH réservée à ce déploiement |

Les secrets de l'application ne sont pas dans GitHub : ils sont dans le fichier d'environnement du
serveur.

## Sur le serveur

Dossier : `/home/deployer/apps/rotaryintervilles2028`.

| Élément | Rôle |
| --- | --- |
| `.env.production` | variables de l'application (modèle : `env.production.example`), droits 600 |
| `data/prod.db` | base SQLite |
| `data/stockage/` | pièces déposées (documents, photos, logos) |
| `data/sauvegardes/` | sauvegardes quotidiennes et copie d'avant déploiement |
| `planificateur.sh` | appelle les routes planifiées (copie de `deploy/planificateur.sh`) |
| `sauvegarde.sh` | sauvegarde quotidienne (copie de `deploy/sauvegarde.sh`) |

Le conteneur `rotaryintervilles2028-app` écoute sur `127.0.0.1:3070`. Le site nginx est
`deploy/nginx.rotaryintervilles2028.org.conf`.

Tâches planifiées (crontab de `deployer`) :

```
7 * * * *    /home/deployer/apps/rotaryintervilles2028/planificateur.sh planificateur >> /home/deployer/apps/rotaryintervilles2028/planificateur.log 2>&1
*/5 * * * *  /home/deployer/apps/rotaryintervilles2028/planificateur.sh communication/file >> /home/deployer/apps/rotaryintervilles2028/planificateur.log 2>&1
40 2 * * *   /home/deployer/apps/rotaryintervilles2028/sauvegarde.sh >> /home/deployer/apps/rotaryintervilles2028/sauvegarde.log 2>&1
```

## Premier compte administrateur

À lancer une fois, depuis un terminal, après le premier déploiement. Le mot de passe est demandé au
clavier ; il n'est jamais passé en argument.

```
ssh -t <serveur> docker exec -it rotaryintervilles2028-app npm run comite:creer-compte -- <email> "<nom>" administrateur
```

## Restaurer une sauvegarde

1. Arrêter le conteneur : `docker stop rotaryintervilles2028-app`.
2. Remplacer `data/prod.db` par la sauvegarde choisie (supprimer `prod.db-wal` et `prod.db-shm`
   s'ils existent) et, si besoin, extraire l'archive `stockage-*.tar.gz` du même moment dans `data/`.
3. Redémarrer : `docker start rotaryintervilles2028-app`.

## À renseigner avant d'ouvrir les inscriptions

- `SMTP_*` : sans eux, aucun courriel ne part (confirmation d'inscription, rappels, campagnes).
- Les coordonnées de règlement (`src/content/reglement.ts`).
- `PAYMENT_PROVIDER=paysecurehub`, `PAYSECUREHUB_API_KEY` et `PAYSECUREHUB_MERCHANT_ID`, une fois le compte marchand ouvert. Le prestataire n'a pas de bac à sable : le premier essai est un vrai paiement, à faire avec un petit montant.
