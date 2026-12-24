# Ajouter un service

1. `nest-cli.json` : ajouter le projet `apps/<nom>` ; `libs/contracts/src/services.ts` : le nom est déjà réservé pour les dix services prévus.
2. Copier la structure d'`apps/auth` : `config/`, `domain/`, `application/`, `infrastructure/`, `presentation/`, `<nom>.module.ts`, `main.ts`.
3. Base : `apps/<nom>/prisma/schema.prisma` avec son propre schéma PostgreSQL (`schemas = ["<nom>"]`, `@@schema("<nom>")`), sa table `outbox_events`, `prisma.config.ts` (variable `<NOM>_DATABASE_URL`), puis un script `prisma:*:<nom>` dans `package.json`.
4. Événements produits : ajouter les types dans `libs/contracts/src/events`, enregistrer des `DomainFact` dans l'entité, laisser le dépôt écrire l'outbox (voir `PrismaUserRepository.save`).
5. Événements consommés : `EventBus.subscribe({ types, group: '<nom>', handler })` dans un `OnApplicationBootstrap`.
6. Passerelle : ajouter une règle dans `DEFAULT_ROUTES` (ou `GATEWAY_ROUTES`), avec ses routes publiques et limites de débit.
7. `docker-compose.yml` : copier le bloc `auth`. `.github/workflows/ci.yml` : rien à changer.
8. Tests : un `*.e2e-spec.ts` qui démarre le module sur une vraie base, comme `apps/auth/test`.
