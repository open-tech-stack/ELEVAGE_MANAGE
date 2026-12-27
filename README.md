# Élevage Manager : backend

Microservices NestJS 12 (monorepo), PostgreSQL (Prisma 7), événements Redis Streams, découverte de services (statique ou Consul), Docker.

| Service | Rôle | Port | État |
|---|---|---|---|
| `gateway` | Point d'entrée unique : jeton, limitation de débit, routage, documentation Swagger assemblée | 3000 | prêt |
| `auth` | Comptes, connexion par code, sessions, blocage, console Open Numeric | 3001 | prêt |
| `tasks` | Tâches de la ferme assignées à l'équipe : échéances, répétition, suivi | 3005 | prêt |
| `health` | Carnet de santé : incidents, pertes par lot, soins et délais d'attente saisis par l'éleveur, sans conseil de médicament ni de dose | 3006 | prêt |
| `finance` | Finances du propriétaire : dépenses, ventes (avertissement de délai d'attente), paie depuis les rémunérations, bilan par lot | 3007 | prêt |
| `content` | Guides d'élevage vérifiés (vétérinaire ou norme), recommandés selon les espèces et l'âge des lots | 3008 | prêt |
| `notifications` | Boîte de réception, annonces d'Open Numeric, préférences, SMS (simulés) déclenchés par les événements | 3009 | prêt |
| `ai-gateway` | Assistant IA en lecture seule (OpenRouter gratuit), quota mensuel par formule, sans médicament ni dose | 3004 | prêt |
| `farms` | Fermes du propriétaire (au moins une), équipe avec rémunérations, lots, contenu de la ferme pour les guides | 3003 | prêt |
| `billing` | Formules, abonnement du propriétaire, paiement Orange Money (déclaration puis vérification), droits d'accès | 3002 | prêt |
| `analytics` | Journal d'audit, usage de la plateforme, progression des fermes (construits à partir des événements) | 3010 | prêt |

## Démarrer en local

```bash
npm ci
cp .env.example .env            # puis remplir : npm run keys:generate donne les clés JWT
docker compose up -d postgres redis consul     # ou un PostgreSQL local
npm run prisma:generate
npm run prisma:migrate:auth
npm run prisma:migrate:billing
npm run prisma:migrate:farms
npm run prisma:migrate:ai-gateway
npm run prisma:migrate:tasks
npm run prisma:migrate:health
npm run prisma:migrate:finance
npm run prisma:migrate:content
npm run prisma:migrate:notifications
npm run prisma:migrate:analytics
npm run start:billing           # http://localhost:3002/docs
npm run start:farms             # http://localhost:3003/docs
npm run start:tasks             # http://localhost:3005/docs
npm run start:health            # http://localhost:3006/docs
npm run start:finance           # http://localhost:3007/docs
npm run start:content           # http://localhost:3008/docs
npm run start:notifications     # http://localhost:3009/docs
npm run start:analytics         # http://localhost:3010/docs
npm run start:ai-gateway        # http://localhost:3004/docs (OPENROUTER_API_KEY requis pour répondre)
npm run start:auth              # http://localhost:3001/docs
npm run start:gateway           # http://localhost:3000/docs (toute l'API)
```

Avec `SEED_DEMO=true`, les comptes du frontend sont créés : propriétaire `70000001` / `111111`, Open Numeric `70000009` / `999999`.

Tout en conteneurs : `docker compose up -d --build` (passerelle sur le port 3000).

Chaque service se lance et s'arrête seul. Si `auth` est arrêté, la passerelle répond `503 SERVICE_UNAVAILABLE` pour ses routes et le reste continue ; au redémarrage il se réenregistre et reprend.

## Qualité

```bash
npm run typecheck && npm run lint
npm test            # tests unitaires
npm run test:e2e    # tests de bout en bout : vraie base PostgreSQL (TEST_DATABASE_URL, par défaut localhost:5433)
```

## Documentation

- `docs/ARCHITECTURE.md` : organisation, couches, événements, découverte, sécurité
- `docs/AJOUTER_UN_SERVICE.md` : pas à pas
- `docs/REGLES_METIER.md` : règles validées avec Open Numeric (abonnement, paiement Orange Money, équipe, guides, IA)
- `docs/FEUILLE_DE_ROUTE.md` : prochains services et ordre
- `docs/DECISIONS.md` : choix techniques et leurs raisons
