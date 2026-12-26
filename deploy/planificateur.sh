#!/bin/sh
# Appelle une route planifiée de l'application, sur le serveur lui-même.
# Usage (crontab de deployer) : planificateur.sh planificateur | communication/file
# Le secret est lu dans le fichier d'environnement et passé à curl par l'entrée standard :
# il n'apparaît ni dans la ligne de commande ni dans les journaux.
set -eu
DOSSIER=/home/deployer/apps/rotaryintervilles2028
ROUTE="${1:-planificateur}"
SECRET=$(grep '^CRON_SECRET=' "$DOSSIER/.env.production" | cut -d= -f2-)
[ -n "$SECRET" ] || { echo "CRON_SECRET absent"; exit 1; }
printf 'header = "Authorization: Bearer %s"\n' "$SECRET" \
  | curl -K - -fsS --max-time 240 -o /dev/null -X POST "http://127.0.0.1:3070/api/$ROUTE"
