# Règles métier validées

## Rôles
Propriétaire (admin de ferme), superviseur, agent de terrain (périmètre : ferme, espèce, lot), Open Numeric (plateforme : super admin, support, finance, contenu). Open Numeric ne lit pas les finances des fermes.

## Abonnement : lié au propriétaire, pas à la ferme
- Un abonnement appartient à un **propriétaire** et couvre **toutes ses fermes**. Les limites de la formule (fermes, superviseurs, agents, lots, quota IA) se comptent sur l'ensemble de ses fermes.
- Formules : Découverte, Standard, Pro, Business (limites et fonctions éditables par Open Numeric). Montants en francs CFA entiers.

## Parcours d'un propriétaire qui s'inscrit seul
1. Il crée son compte (numéro + code). Son statut d'abonnement est **aucun**.
2. Il **choisit une formule**. L'écran affiche le montant et la consigne de paiement : composer `*144*10*65033742*<montant>#` (Orange Money, numéro et modèle configurables, d'autres moyens pourront s'ajouter).
3. Après avoir payé, il remplit le **formulaire de déclaration** : numéro utilisé pour le dépôt, **montant exactement identique**, et si possible la référence de la transaction, la date et l'heure. Il soumet. L'abonnement passe en **en attente**. Il voit un écran d'attente ; il ne peut pas encore créer de ferme.
4. Open Numeric voit la demande dans la console (propriétaire, formule, montant attendu, numéro déclaré, date de la demande) et la compare au relevé Orange Money. Il saisit la **vérification** : référence de la transaction, date et heure de réception, montant reçu, numéro de l'émetteur.
   - Le montant reçu est égal au montant attendu et la référence est nouvelle : **activation** de l'abonnement (début aujourd'hui, durée de la formule). Un paiement ne peut servir qu'une fois (référence unique).
   - Sinon : **rejet** avec motif (montant différent, paiement introuvable). Le propriétaire est prévenu et peut corriger ou refaire une déclaration.
5. À l'activation, le propriétaire est dirigé vers la **création de sa ferme**, puis de ses élevages (lots).

## Autres moyens de paiement
Espèces ou autre : Open Numeric crée le compte, enregistre le paiement (moyen « espèces » ou « autre », note) et active l'abonnement directement, puis remet les identifiants au propriétaire. Même historique, même journal d'audit.

## Cycle de l'abonnement
Aucun → en attente → actif → expirant (rappel à 15 jours) → expiré. Open Numeric peut prolonger, changer de formule, suspendre, reprendre, résilier. Suspendu, résilié ou expiré : les fermes du propriétaire passent en lecture seule.

## Gestion de ses fermes par le propriétaire
- CRUD complet de ses fermes, **sauf** que la dernière ferme ne peut pas être supprimée (au moins une). Suppression = archivage d'abord.
- CRUD de ses superviseurs et agents, de leurs périmètres, des tâches, lots, stocks, incidents, etc., dans les limites de la formule.

## Équipe et salaires
Chaque membre (superviseur, agent) a une fiche **rémunération** : salaire mensuel, jour de paie, primes et retenues éventuelles. Fonction soumise à la formule (paie). Les bulletins sont visibles du propriétaire et du membre concerné seulement.

## Guides selon le contenu de la ferme
Les guides proposés dépendent de ce que contient la ferme : espèces élevées, stade des lots (démarrage, croissance, finition, récolte), équipements. Un propriétaire qui élève des poulets de chair ne voit pas les guides du poisson-chat tant qu'il n'en a pas. Chaque guide porte un statut : vérifié (vétérinaire nommé avec contact, ou Open Numeric avec justificatif de norme), en attente, à vérifier, non vérifié.

## Assistant IA
Fournisseur gratuit pour démarrer : OpenRouter, avec le routeur `openrouter/free` par défaut et une liste de modèles de secours configurable. Lecture seule : il ne modifie jamais de donnée, ne donne ni médicament ni dose. Quota par formule. Mode simulé disponible.

## SMS
Simulés au départ (boîte d'envoi), configurables pour un fournisseur réel plus tard.
