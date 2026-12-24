# Image générique : docker build -f docker/Dockerfile --build-arg APP=auth -t elevage/auth .
# Chaque service a la sienne, même Dockerfile.
FROM node:22-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
ARG APP
COPY . .
# Le client Prisma n'existe que pour les services qui ont une base (dossier apps/<APP>/prisma).
RUN if [ -f apps/${APP}/prisma.config.ts ]; then npx prisma generate --config apps/${APP}/prisma.config.ts; fi
RUN npx nest build ${APP}

# Tâche ponctuelle : applique les migrations du service (docker compose run --rm migrate-auth).
FROM build AS migrate
ARG APP
ENV APP=${APP}
CMD ["sh", "-c", "npx prisma migrate deploy --config apps/${APP}/prisma.config.ts"]

FROM node:22-slim AS runtime
ARG APP
ENV NODE_ENV=production APP=${APP}
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
# Arrêt propre : le service se retire du registre et termine les requêtes en cours.
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s CMD curl -fsS "http://localhost:${PORT:-3000}/health/live" || exit 1
CMD ["sh", "-c", "node dist/apps/${APP}/src/main.js"]
