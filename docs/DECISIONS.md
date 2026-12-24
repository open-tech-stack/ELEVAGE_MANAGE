# Décisions techniques

| Sujet | Choix | Raison |
|---|---|---|
| NestJS | 12.x, application compilée en CommonJS | 12 est la version stable courante ; ses paquets sont en ESM et se chargent depuis du CommonJS (Node ≥ 22.12), ce qui évite de tout migrer en ESM. |
| Prisma | 7.10 (client sans moteur natif, adaptateur `pg`, une configuration par service) | La v8 n'a plus de génération de client et n'est pas compatible avec la v7. Version épinglée. |
| Base | Un schéma PostgreSQL par service, une connexion par service | Isolation sans multiplier les bases au départ ; passer à une base par service ne change que l'adresse. |
| Bus | Redis Streams, interface `EventBus` | Léger, durable, groupes de consommateurs. Kafka remplacera le pilote si le volume l'exige, sans toucher au métier. |
| Découverte | Consul (HTTP) ou adresses statiques | Nest n'a pas d'équivalent intégré à Eureka ; Consul est la référence indépendante du langage. Le pilote Consul est écrit mais pas encore éprouvé sur un vrai Consul. |
| Identifiants | UUID v7 générés par l'application | Triables par date, générés avant l'écriture (utile aux événements). |
| Tests | Vitest + SWC, tests de bout en bout sur une vraie base | Jest ne charge pas encore NestJS 12 sur Node 22. |
| IA | OpenRouter (compatible OpenAI), `openrouter/free` par défaut | Gratuit pour démarrer ; le modèle, l'adresse et la clé sont de la configuration. Les modèles « decider » ne sont pas des modèles de discussion. |
