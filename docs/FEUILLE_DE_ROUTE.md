# Feuille de route des services

| # | Service | Contenu | Dépend de |
|---|---|---|---|
| 1 | `gateway`, `auth` | **Fait.** Comptes, sessions, blocage, console, routage, documentation. | |
| 2 | `billing` (prêt) | Formules, abonnement **du propriétaire**, déclaration de paiement Orange Money, vérification par Open Numeric, activation, prolongation, suspension, résiliation, limites, événement `SubscriptionChanged`. | auth |
| 3 | `farms` (prêt) | Fermes (CRUD, au moins une par propriétaire), équipe et périmètres, rémunérations, lots, événements d'élevage, stocks. Verrouille les fermes selon l'abonnement. | auth, billing |
| 4 | `tasks` (socle prêt : tâches, assignation, répétition ; à venir : preuves, validation, protocoles) | Protocoles, tâches du jour, preuves, validation, reports. | farms |
| 5a | `health` (prêt) | Incidents, pertes par lot (taux), soins et vaccins saisis par l'éleveur, délais d'attente, rappels, synthèse. Aucun conseil de médicament ni de dose. | farms |
| 5b | `finance` (prêt) | Dépenses, ventes avec avertissement de délai d'attente, paie à partir des rémunérations de l'équipe, bilan par lot. Propriétaire seulement. | farms, health, billing |
| 6 | `content` (prêt) | Guides, statuts de vérification (vétérinaire ou norme), liens joints, recommandation selon les espèces et l'âge des lots. À venir : modèles d'élevage. | farms |
| 7 | `notifications` (prêt) | Boîte de réception, annonces, préférences, SMS simulés (boîte d'envoi) déclenchés par paiement, abonnement, tâche assignée, incident grave, ajout à une ferme. À venir : rappels de tâches en retard et de vaccins, vrai fournisseur SMS. | tous (événements), auth |
| 8 | `ai-gateway` (prêt) | Assistant, quota, filtre médicament/dose, OpenRouter. | billing, farms |
| 9 | `analytics` (prêt) | Journal d'audit (identifiants seulement), compteurs quotidiens, indicateurs de la plateforme, progression par ferme (propriétaire et superviseurs). Les opérations financières ne sont jamais montrées à Open Numeric. À venir : automatisations (règles de rappel), export des statistiques. | tous (événements), farms |

Chaque étape livre : service, migrations, Swagger, tests de bout en bout, ligne dans la passerelle, branchement du frontend écran par écran (la fausse API du frontend est remplacée route par route).
