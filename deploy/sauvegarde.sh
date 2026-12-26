#!/bin/sh
# Sauvegarde quotidienne : copie cohérente de la base (faite par SQLite, site en marche) et archive
# des pièces déposées, prises au même moment. Garde 14 jours.
# Usage (crontab de deployer) : sauvegarde.sh
set -eu
DOSSIER=/home/deployer/apps/rotaryintervilles2028
NOM=rotaryintervilles2028-app
JOUR=$(date +%Y%m%d-%H%M)
mkdir -p "$DOSSIER/data/sauvegardes"
docker exec "$NOM" node -e '
  const Base = require("better-sqlite3");
  const base = new Base("/data/prod.db", { readonly: true });
  base.backup(process.argv[1]).then(() => base.close()).catch((e) => { console.error(e.message); process.exit(1); });
' "/data/sauvegardes/base-$JOUR.db"
tar -czf "$DOSSIER/data/sauvegardes/stockage-$JOUR.tar.gz" -C "$DOSSIER/data" stockage
find "$DOSSIER/data/sauvegardes" -maxdepth 1 -type f \( -name 'base-*.db' -o -name 'stockage-*.tar.gz' \) -mtime +14 -delete
echo "$(date '+%F %T') sauvegarde $JOUR faite"
