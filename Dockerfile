# Image de production du site des Intervilles de Daloa 2028.
# Construite par .github/workflows/ci-cd.yml, lancée sur le serveur avec un volume monté sur /data
# (base SQLite et pièces déposées). Mode d'emploi : deploy/README.md.

# Étape 1 : dépendances (les outils de compilation ne servent que si un module natif n'a pas de
# binaire prêt pour cette version de Node).
FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

# Étape 2 : construction
FROM node:24-bookworm-slim AS builder
WORKDIR /app
# Adresses publiques : elles entrent dans les pages préparées à la construction.
ARG APP_URL="http://localhost:3000"
ARG SITE_URL="http://localhost:3000"
ENV APP_URL=${APP_URL}
ENV SITE_URL=${SITE_URL}
ENV NEXT_TELEMETRY_DISABLED=1
# Base jetable, le temps de la construction. La vraie base est sur le volume /data.
ENV DATABASE_URL="file:/tmp/construction.db"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate \
  && npx prisma migrate deploy \
  && npm run build \
  && npm prune --omit=dev \
  && rm -rf .next/cache /tmp/construction.db*

# Étape 3 : exécution
FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOME=/tmp
COPY --from=builder /app/package.json /app/package-lock.json /app/prisma.config.ts /app/next.config.ts /app/tsconfig.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
# Les sources servent au script de création de compte (npm run comite:creer-compte).
COPY --from=builder /app/src ./src
# Le conteneur tourne sous le compte du serveur (option --user) : le cache de Next et /data
# doivent rester inscriptibles quel que soit ce compte.
RUN mkdir -p .next/cache /data && chmod 777 .next/cache /data
USER node
EXPOSE 3000
# Les migrations passent avant le démarrage du code, jamais après.
CMD ["sh", "-c", "npx prisma migrate deploy && npx next start -H 0.0.0.0 -p ${PORT}"]
