# Architecture

## Vue d'ensemble

```
Frontend (Vercel) ──► gateway ──► auth        ──► PostgreSQL, schéma « auth »
                         │  └───► (autres services, même modèle)
                         └ Swagger assemblé, limites de débit, vérification du jeton
Services ──► Redis Streams (événements)   Services ──► Consul ou adresses statiques (découverte)
```

## Un service, quatre couches

```
apps/<service>/src/
  domain/          règles métier pures : entités, objets valeur, erreurs, PORTS (classes abstraites)
  application/     cas d'usage (un fichier = une intention), vues, mappeurs, services applicatifs
  infrastructure/  adaptateurs : Prisma (dépôts), Argon2, JWT, SMS simulé… ils implémentent les ports
  presentation/    contrôleurs, DTO (validation + Swagger), mappeurs application → réponse
```

Règle de dépendance : `presentation → application → domain ← infrastructure`. Le domaine n'importe ni Nest, ni Prisma. Les adaptateurs se branchent dans `<service>.module.ts` (`{ provide: UserRepository, useClass: PrismaUserRepository }`) : changer de base, d'envoyeur de SMS ou de fournisseur d'IA ne touche ni le domaine ni les cas d'usage (SOLID : inversion de dépendance, ouvert/fermé).

## Bibliothèques partagées (`libs/`)

| Lib | Contenu |
|---|---|
| `contracts` | Types seuls : noms de services, rôles, codes d'erreur, enveloppe et catalogue d'événements. Aucun service n'importe le code d'un autre : il passe par ici. |
| `common` | Configuration validée (zod), erreurs métier et filtre unique, identifiant de corrélation, journaux JSON (secrets masqués), santé, pagination, démarrage commun (Swagger, helmet, validation). |
| `security` | Vérification des jetons RS256 (clé publique seule), garde « refus par défaut », `@Public()`, `@PlatformRoles()`, `@CurrentPrincipal()`. |
| `discovery` | `ServiceRegistry` (pilotes `static`, `memory`, `consul`), tourniquet, auto-enregistrement et battement de vie. |
| `messaging` | `EventBus` (pilotes `memory`, `redis`), outbox transactionnelle, relais, file morte. |

## Événements

Un service écrit sa donnée et l'événement dans la même transaction (table `outbox_events` de sa base). Un relais publie ensuite sur le bus (Redis Streams, un groupe de consommateurs par service, accusé après traitement, trois essais puis flux `elevage.events.dead`). Aucun événement ne contient de code d'accès. Catalogue : `libs/contracts/src/events`.

## Découverte et arrêt d'un service

`DISCOVERY_DRIVER=static` : adresses `SERVICES_<NOM>_URL` (local, petit VPS). `consul` : le service s'enregistre au démarrage, confirme qu'il est vivant toutes les 5 s, se retire à l'arrêt ; un service tombé disparaît du registre. La passerelle choisit en tourniquet, met de côté une instance après 3 échecs, réessaie une fois les lectures sur une autre instance, sinon répond 503.

## Sécurité

- Codes d'accès : Argon2id ; 5 essais faux = verrouillage 15 min et signalement « suspect » ; limitation de débit à la passerelle ; chronométrage égalisé pour les numéros inconnus.
- Jetons : accès RS256 court (15 min), rafraîchissement opaque à usage unique avec détection de réutilisation (toute la famille est coupée). Blocage d'un compte : sessions coupées aussitôt.
- Le service auth signe ; les autres ne reçoivent que la clé publique. La passerelle et chaque service vérifient le jeton (confiance zéro).
- Secrets uniquement par variables d'environnement ; `.env` n'est jamais versionné.

## Configuration

Toute valeur qui peut changer est une variable validée au démarrage (`apps/*/src/config`). Un service mal configuré refuse de démarrer en listant les variables en cause. Les paramètres métier modifiables à chaud (formules, montants, messages) iront en base, gérés depuis la console.
