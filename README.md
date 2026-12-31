<div align="center">

# 🐔🐟 Élevage Manager

**Le backend qui aide les éleveurs à suivre leurs fermes : lots, équipe, tâches, santé, finances, guides vérifiés et assistant IA.**

Fait par [Open Numeric](https://opennumeric.com) · Ouagadougou, Burkina Faso

![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma%207-336791?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Événements-Redis%20Streams-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-compose-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/tests-331%20passent-2EA44F)

</div>

---

## ✨ En bref

Élevage Manager aide un éleveur (poulets de chair, silures) à tenir sa ferme **sans papier** : il crée ses lots, assigne des tâches à son équipe, note les incidents et les soins, suit ses dépenses et ses ventes, lit des guides vérifiés et pose ses questions à un assistant.

Ce dépôt contient **tout le backend** : 12 services NestJS indépendants derrière une seule porte d'entrée.

| Pour qui | Ce qu'elle ou il peut faire |
|---|---|
| 👨‍🌾 **Propriétaire** | Ses fermes (au moins une), son équipe et ses salaires, ses lots, ses finances, son abonnement |
| 🧑‍💼 **Superviseur** | Suivre et corriger le travail de la ferme, sans voir les finances |
| 🧑‍🔧 **Agent de terrain** | Ses tâches, signaler un incident, noter les pertes |
| 🏢 **Open Numeric** | Vérifier les paiements, suivre l'usage, publier guides et annonces, aider les utilisateurs |

> **Règles de fond :** aucun achat ni vente *dans* la plateforme · l'abonnement appartient au **propriétaire**, pas à la ferme · **l'IA ne modifie jamais les données et ne donne ni médicament ni dose** · Open Numeric ne lit jamais les finances d'une ferme.

---

## 🧭 Comment ça marche

### Vue d'ensemble

Le frontend ne parle qu'à la **passerelle**. Elle vérifie le jeton, limite le débit, puis envoie la requête au bon service. Chaque service a sa propre base (un schéma PostgreSQL à lui) et ne lit jamais celle d'un autre.

```mermaid
flowchart LR
  F["📱 Frontend<br/>(Next.js, PWA)"] -->|"HTTPS + jeton"| G["🚪 Passerelle :3000<br/>jeton · débit · routage · Swagger"]
  G --> AUTH["auth :3001"]
  G --> BILL["billing :3002"]
  G --> FARMS["farms :3003"]
  G --> AI["ai-gateway :3004"]
  G --> TASKS["tasks :3005"]
  G --> HEALTH["health :3006"]
  G --> FIN["finance :3007"]
  G --> CONT["content :3008"]
  G --> NOTIF["notifications :3009"]
  G --> ANA["analytics :3010"]
  G --> MEDIA["media :3011"]
  G --> PRODUCTION["production :3012"]
  MEDIA --- STORE[("🗂️ Stockage privé<br/>Vercel Blob · S3 · disque")]
  AUTH & BILL & FARMS & AI & TASKS & HEALTH & FIN & CONT & NOTIF & ANA & MEDIA --- DB[("🐘 PostgreSQL<br/>un schéma par service")]
  AUTH & BILL & FARMS & TASKS & HEALTH & FIN & CONT -. "événements" .-> BUS{{"📨 Redis Streams"}}
  BUS -. "événements" .-> NOTIF & ANA & FARMS & TASKS & HEALTH & FIN & BILL
```

### Les deux façons dont les services se parlent

| | **Appel direct** (synchrone) | **Événement** (asynchrone) |
|---|---|---|
| Quand | Il faut une réponse tout de suite | Un fait s'est produit, d'autres réagissent |
| Exemple | `finance` demande à `farms` : « cet utilisateur a-t-il accès à cette ferme ? » | `tasks` annonce « tâche assignée » ; `notifications` prévient l'agent |
| Comment | HTTP, avec le **jeton de l'utilisateur** (ses droits s'appliquent) ou une clé interne | Le service écrit l'événement dans sa base **dans la même transaction** que le changement, puis un relais le publie |
| Si l'autre est en panne | Erreur claire `503` sans casser le reste | L'événement attend et sera livré au retour du service |

Le relais d'événements est le **modèle « boîte d'envoi »** (*outbox*) : jamais de changement sans événement, jamais d'événement sans changement. Un événement livré deux fois est ignoré (chaque consommateur garde son identifiant).

### Parcours d'un propriétaire

```mermaid
sequenceDiagram
  actor P as Propriétaire
  participant G as Passerelle
  participant A as auth
  participant B as billing
  actor ON as Open Numeric
  participant N as notifications
  P->>G: S'inscrit (téléphone + code à 6 chiffres)
  G->>A: création du compte
  P->>G: Choisit une formule
  G->>B: abonnement « en attente » + consigne Orange Money
  Note over P: Compose *144*10*65033742*montant#
  P->>G: Déclare le paiement (numéro + même montant)
  ON->>G: Compare avec le relevé et vérifie
  G->>B: paiement vérifié → abonnement actif
  B-->>N: événement « paiement vérifié »
  N-->>P: notification + SMS
  P->>G: Crée sa ferme, ses lots, son équipe…
```

- **Gratuit :** la formule *Découverte* s'active toute seule (assistant seulement).
- **Espèces :** Open Numeric crée le compte, enregistre le paiement et active l'abonnement, puis remet les identifiants.
- **Abonnement expiré ou suspendu :** les fermes passent en **lecture seule** (rien n'est perdu), les écritures répondent `SUBSCRIPTION_LOCKED`.

### Qui a le droit de quoi

```mermaid
flowchart TD
  R["Requête + jeton"] --> G{"Passerelle :<br/>jeton valide ?"}
  G -- non --> E1["401"]
  G -- oui --> S{"Service :<br/>rôle plateforme ?"}
  S -- "Open Numeric (Support, Finance, Contenu)" --> PL["Routes d'administration"]
  S -- "utilisateur" --> FA{"farms : membre<br/>de cette ferme ?"}
  FA -- non --> E2["404 (la ferme n'existe pas pour lui)"]
  FA -- "oui : propriétaire / superviseur / agent" --> AB{"billing : abonnement<br/>actif et fonction incluse ?"}
  AB -- non --> E3["403 SUBSCRIPTION_LOCKED / FEATURE_NOT_INCLUDED"]
  AB -- oui --> OK["✅ Action"]
```

| Formule | Prix / mois | Fonctions |
|---|---|---|
| Découverte | 0 F | assistant |
| Standard | 5 000 F | + finances, simulateur, rapports, partenaires |
| Pro | 12 000 F | + paie, exports |
| Business | 30 000 F | tout, avec les plus grandes limites |

*(limites et fonctions modifiables par Open Numeric)*

---

## 🧩 Les services

| Service | Port | Ce qu'il fait |
|---|---|---|
| 🚪 **gateway** | 3000 | Porte d'entrée unique : jeton, limitation de débit, routage, coupe-circuit, documentation Swagger assemblée |
| 🔐 **auth** | 3001 | Comptes, connexion par code (5 erreurs = blocage 15 min), sessions, blocage de compte, console Open Numeric |
| 💳 **billing** | 3002 | Formules, abonnement du propriétaire, paiement Orange Money (déclaration puis vérification), droits d'accès |
| 🌾 **farms** | 3003 | Fermes (au moins une), équipe et rémunérations, lots, contenu de la ferme, vue d’ensemble pour la console Open Numeric, suspension d’une ferme par Open Numeric (tout est bloqué avec le motif), nouveau code d’un membre |
| 🤖 **ai-gateway** | 3004 | Assistant IA en **lecture seule** (OpenRouter gratuit), quota mensuel par formule, filtre médicament/dose |
| ✅ **tasks** | 3005 | Tâches assignées à l'équipe : échéances, répétition, suivi |
| 🩺 **health** | 3006 | Incidents (prise en charge, liste de contrôle, discussion avec photos), pertes par lot, soins et délais d'attente saisis par l'éleveur |
| 💰 **finance** | 3007 | Dépenses (un superviseur les propose, le propriétaire valide), ventes (avertit si un délai d'attente court), paie avec avance et prime, bilan par lot. Finances lisibles par le propriétaire seulement |
| 📚 **content** | 3008 | Guides vérifiés (vétérinaire ou norme), recommandés selon l'espèce et l'âge des lots ; annuaire de partenaires (numéro révélé à la demande, mises en relation comptées), progression de lecture et scores gardés par utilisateur |
| 🔔 **notifications** | 3009 | Boîte de réception, annonces, préférences, SMS (simulés pour l'instant) |
| 📈 **analytics** | 3010 | Journal d'audit, usage de la plateforme, progression des fermes |
| 🌾 **production** | 3012 | Journal des lots (distribution, pesées, eau, ajouts/pertes), stock d'intrants avec prévision de rupture, protocoles par espèce qui créent les tâches du lot, chiffres (aliment, croissance, indice de consommation) |
| 🗂️ **media** | 3011 | Photos, documents, vidéos : stockage privé (Vercel Blob, S3 ou disque), type reconnu à partir du contenu, droits par ferme |

Chaque service **se lance et s'arrête seul**. Si `auth` est arrêté, la passerelle répond `503 SERVICE_UNAVAILABLE` pour ses routes et tout le reste continue ; au redémarrage il se réenregistre et reprend.

---

## 🚀 Démarrer

### Prérequis
Node.js ≥ 22.12, Docker (ou un PostgreSQL local).

### Tout en conteneurs (le plus simple)

```bash
cp .env.example .env
npm ci && npm run keys:generate     # affiche les clés JWT à coller dans .env
# renseigner aussi INTERNAL_API_KEY (16 caractères minimum, la même pour tous les services)
docker compose up -d postgres redis consul
docker compose --profile tools run --rm migrate-auth     # idem : migrate-billing, migrate-farms, …
docker compose up -d --build                             # passerelle sur http://localhost:3000
```

### En local, service par service

```bash
npm ci
cp .env.example .env
npm run keys:generate
docker compose up -d postgres redis consul
npm run prisma:generate
npm run prisma:migrate           # applique les migrations de tous les services
npm run start:auth               # http://localhost:3001/docs
npm run start:billing            # …et ainsi de suite : start:farms, start:tasks, start:health,
npm run start:gateway            # start:finance, start:content, start:notifications, start:analytics, start:media, start:production,
                                 # start:ai-gateway (OPENROUTER_API_KEY requis pour répondre)
```

Toute l'API est ensuite décrite sur **http://localhost:3000/docs** (Swagger).

Avec `SEED_DEMO=true`, des comptes de démonstration sont créés : propriétaire `70000001` / `111111`, Open Numeric `70000009` / `999999`. **Jamais en production.**

### Réglages importants (`.env`)

| Variable | Rôle |
|---|---|
| `<SERVICE>_DATABASE_URL` | Base de chaque service, terminée par `?schema=<service>` |
| `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` | Signature (auth) et vérification (tous) des jetons |
| `INTERNAL_API_KEY` | Clé de service à service, **identique partout** |
| `EVENT_BUS_DRIVER` | `memory` (un seul processus, tests) ou `redis` (production) |
| `DISCOVERY_DRIVER` | `static` (adresses `SERVICES_<SVC>_URL`) ou `consul` |
| `OPENROUTER_API_KEY` | Assistant IA |
| `ORANGE_MONEY_MERCHANT_NUMBER` | Numéro marchand affiché dans la consigne de paiement |

> ⚠️ Ne jamais publier `.env` : il contient les clés et l'adresse de la base. Il est ignoré par git.

---

### 🗂️ Fichiers : où ils sont rangés

Le service **media** garde les informations du fichier dans PostgreSQL et le contenu dans un **stockage d'objets privé**. Rien n'est lisible sans jeton : le fichier ne passe que par `GET /api/v1/media/:id/content`, qui vérifie d'abord que la personne a le droit de voir la ferme. Le type réel est reconnu **à partir du contenu** (un HTML renommé en `.png` est refusé ; pas de SVG ni d'exécutable). Tailles par défaut : image 10 Mo, document 20 Mo, vidéo 60 Mo.

On choisit le stockage avec `STORAGE_DRIVER`, sans toucher au code :

| Valeur | À utiliser pour | À renseigner |
|---|---|---|
| `local` | développement, tests | `STORAGE_LOCAL_DIR` |
| `vercel-blob` | production sur Vercel | `BLOB_READ_WRITE_TOKEN` d'un store **privé** (Vercel → Storage → Blob → Create, accès *Private*) |

> **Store partagé** : `STORAGE_PREFIX=elevage-manager` range tous les fichiers dans le dossier `elevage-manager/` du store (valable pour tous les drivers), ce qui permet de réutiliser un store existant (ex. `open-numeric-media`). `BLOB_ACCESS=public` si ce store est public.
| `s3` | object store de Prisma, Cloudflare R2, AWS S3, MinIO | `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (bucket **privé**) |

Envoi : `POST /api/v1/media` en `multipart/form-data` (champ `file`, plus `farmId`, `purpose`, `refType`, `refId`). Les guides, partenaires et annonces de la plateforme se publient sans `farmId`, avec un compte Contenu.

## 🏗️ Comment un service est construit

Tous les services suivent la même forme, pour qu'on s'y retrouve vite et qu'on ajoute un service en suivant le modèle (`docs/AJOUTER_UN_SERVICE.md`).

```
apps/<service>/
├── prisma/                  schéma + migrations SQL du service (un schéma PostgreSQL à lui)
├── src/
│   ├── domain/              règles métier pures : entités, erreurs, « ports » (interfaces)
│   ├── application/         cas d'usage, vues, mappers : ce que le service sait faire
│   ├── infrastructure/      Prisma, appels aux autres services, consommateurs d'événements
│   ├── presentation/        contrôleurs HTTP, DTO validés, Swagger
│   └── <service>.module.ts  assemble le tout (injection de dépendances)
└── test/                    tests de bout en bout sur une vraie base PostgreSQL
libs/
├── common/       configuration, erreurs, journaux, pagination, boîte d'envoi des événements
├── contracts/    types partagés : événements, codes d'erreur, rôles, formules
├── security/     lecture du jeton, rôles, décorateurs
├── discovery/    découverte des services (statique ou Consul) et client HTTP entre services
└── messaging/    bus d'événements (mémoire ou Redis Streams)
```

Principes : **SOLID** (le domaine ne dépend d'aucune bibliothèque), **un service = une base**, **erreurs métier traduites une seule fois** en réponses HTTP claires, **aucune donnée sensible dans les événements** (ni montant, ni salaire).

---

## 🧪 Qualité

```bash
npm run typecheck && npm run lint
npm test            # tests unitaires
npm run test:e2e    # bout en bout : vraie base PostgreSQL (TEST_DATABASE_URL, par défaut localhost:5433)
```

Chaque service est testé à travers son API HTTP, avec les services voisins remplacés par de faux services, et une vraie base PostgreSQL.

### Vérifier que tous les services communiquent

```bash
npm run build
bash scripts/verify-stack.sh     # exige PostgreSQL migré, redis-server et jq
```

Le script lance les 10 services et la passerelle **en processus séparés avec un vrai Redis**, puis déroule un parcours complet à travers la passerelle : inscription, paiement vérifié, ferme, lot, agent, tâche, incident grave, soin, vente avec avertissement, guide recommandé, panne et reprise d'un service, suppression d'une ferme. Il contrôle à chaque étape que les bons services ont réagi (notifications, SMS, statistiques, audit) et affiche ✅ ou ❌.

---

## 📖 Documentation

| Document | Contenu |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Organisation, couches, événements, découverte, sécurité |
| [`docs/REGLES_METIER.md`](docs/REGLES_METIER.md) | Règles validées avec Open Numeric : abonnement, paiement Orange Money, équipe, guides, IA |
| [`docs/AJOUTER_UN_SERVICE.md`](docs/AJOUTER_UN_SERVICE.md) | Ajouter un service pas à pas |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Choix techniques et leurs raisons |
| [`docs/FEUILLE_DE_ROUTE.md`](docs/FEUILLE_DE_ROUTE.md) | Ce qui est fait, ce qui vient |

---

## 🗺️ État du projet

- ✅ Les 12 services sont écrits, testés et documentés (Swagger).
- 🔜 Branchement du frontend sur la vraie API, écran par écran.
- 🔜 Hébergement et migrations sur la base de production.
- 🔜 Vrai fournisseur de SMS (aujourd'hui simulé), rappels automatiques, modèles d'élevage.

<div align="center">

Conçu avec ❤️ par **Open Numeric** · Burkina Faso

</div>
