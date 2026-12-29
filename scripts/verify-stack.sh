#!/usr/bin/env bash
# Vérifie que tous les services communiquent : lance les 12 services compilés (npm run build d'abord),
# avec un vrai Redis pour les événements, puis déroule un parcours complet à travers la passerelle.
# Prérequis : PostgreSQL (migrations appliquées), redis-server, jq, et les variables JWT du .env (ou /tmp/smoke.env).
# Variables : DB (adresse PostgreSQL sans ?schema), ENV_FILE (fichier de clés JWT), REDIS_PORT.
set -uo pipefail
cd "$(dirname "$0")/.."
DB="${DB:-postgresql://postgres@localhost:5433/elevage}"
ENV_FILE="${ENV_FILE:-/tmp/smoke.env}"
REDIS_PORT="${REDIS_PORT:-6390}"
KEY="cle-verif-interne-0123456789"
LOGS="${LOGS:-/tmp/verify-logs}"; mkdir -p "$LOGS"
G=http://127.0.0.1:3000/api/v1
pass=0; fail=0
ok()  { pass=$((pass+1)); echo "  ✅ $1"; }
bad() { fail=$((fail+1)); echo "  ❌ $1 — $2"; }
check() { [ "$2" = "$3" ] && ok "$1" || bad "$1" "attendu « $3 », reçu « $2 »"; }
j() { jq -r "$1" 2>/dev/null; }
req() { # req METHOD PATH TOKEN [JSON] → corps ; code dans $CODE
  local out; out=$(curl -s -w '\n%{http_code}' -X "$1" "$G$2" ${3:+-H "Authorization: Bearer $3"} -H 'content-type: application/json' ${4:+-d "$4"})
  CODE=$(echo "$out" | tail -n1); BODY=$(echo "$out" | sed '$d')
}
wait_for() { # wait_for "description" commande… (jusqu'à 15 s)
  local d="$1"; shift; for _ in $(seq 1 30); do if "$@" >/dev/null 2>&1; then ok "$d"; return; fi; sleep 0.5; done; bad "$d" "délai dépassé"
}

cleanup() { pkill -f "dist/apps/" 2>/dev/null; redis-cli -p "$REDIS_PORT" shutdown nosave 2>/dev/null; }
trap cleanup EXIT
pkill -f "dist/apps/" 2>/dev/null; sleep 1

echo "▶ Démarrage de Redis et des services"
redis-server --port "$REDIS_PORT" --save "" --appendonly no --daemonize yes >/dev/null; sleep 1
set -a; . "$ENV_FILE"; set +a
export NODE_ENV=development LOG_LEVEL=warn SWAGGER_ENABLED=false DISCOVERY_DRIVER=static EVENT_BUS_DRIVER=redis REDIS_URL="redis://127.0.0.1:$REDIS_PORT" INTERNAL_API_KEY="$KEY"
n=0; for s in AUTH:3001 BILLING:3002 FARMS:3003 AI_GATEWAY:3004 TASKS:3005 HEALTH:3006 FINANCE:3007 CONTENT:3008 NOTIFICATIONS:3009 ANALYTICS:3010 MEDIA:3011 PRODUCTION:3012; do export "SERVICES_${s%%:*}_URL=http://127.0.0.1:${s##*:}"; done
run() { # run service port DBVAR schema
  env PORT="$2" "$3=$DB?schema=$4" node "dist/apps/$1/src/main.js" >"$LOGS/$1.log" 2>&1 &
}
BOOTSTRAP_ADMIN_PHONE=70000009 BOOTSTRAP_ADMIN_CODE=999999 run auth 3001 AUTH_DATABASE_URL auth
run billing 3002 BILLING_DATABASE_URL billing; run farms 3003 FARMS_DATABASE_URL farms; run ai-gateway 3004 AI_DATABASE_URL ai
run tasks 3005 TASKS_DATABASE_URL tasks; run health 3006 HEALTH_DATABASE_URL health; run finance 3007 FINANCE_DATABASE_URL finance
run content 3008 CONTENT_DATABASE_URL content; run notifications 3009 NOTIFICATIONS_DATABASE_URL notifications; run analytics 3010 ANALYTICS_DATABASE_URL analytics
STORAGE_DRIVER=local STORAGE_LOCAL_DIR="$LOGS/storage" run media 3011 MEDIA_DATABASE_URL media
run production 3012 PRODUCTION_DATABASE_URL production
PORT=3000 node dist/apps/gateway/src/main.js >"$LOGS/gateway.log" 2>&1 &
for p in 3001 3002 3003 3004 3005 3006 3007 3008 3009 3010 3011 3012 3000; do for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$p/health/live" && break; sleep 0.5; done; done

tok() { curl -s -X POST $G/auth/login -H 'content-type: application/json' -d "{\"phone\":\"$1\",\"code\":\"$2\"}" | j .accessToken; }
SUF=$(( RANDOM % 9000 + 1000 ))
OWNER_PHONE="7${SUF}01"; OWNER_PHONE="${OWNER_PHONE}$((RANDOM%90+10))"; OWNER_PHONE=${OWNER_PHONE:0:8}
AGENT_PHONE="6${SUF}02"; AGENT_PHONE="${AGENT_PHONE}$((RANDOM%90+10))"; AGENT_PHONE=${AGENT_PHONE:0:8}

echo; echo "▶ 1. Passerelle et découverte"
ADMIN=$(tok 70000009 999999); [ -n "$ADMIN" ] && ok "connexion Open Numeric (auth via passerelle)" || bad "connexion Open Numeric" "pas de jeton"
req GET /gateway/services "$ADMIN"; check "les 12 services sont « up » dans la passerelle" "$(echo "$BODY" | j '[.services[]|select(.status=="up")]|length')" 12
req GET /plans; check "billing joignable (formules publiques)" "$CODE" 200

echo; echo "▶ 2. Inscription, abonnement, fermes (auth → billing → farms)"
req POST /auth/register "" "{\"name\":\"Awa Test\",\"phone\":\"$OWNER_PHONE\",\"code\":\"123456\"}"; check "inscription du propriétaire" "$CODE" 201
OWNER=$(tok "$OWNER_PHONE" 123456); OWNER_ID=$(curl -s $G/auth/me -H "Authorization: Bearer $OWNER" | j .id)
req POST /farms "$OWNER" '{"name":"Ferme test"}'; check "création de ferme sans abonnement refusée (billing → farms)" "$CODE" 403
req POST /payments/declarations "$OWNER" '{"planId":"pro","months":1,"payerNumber":"70111111","amount":12000,"reference":"OM-VERIF-'$SUF'"}'; check "déclaration de paiement Pro" "$CODE" 201
PAY=$(echo "$BODY" | j .id)
req POST "/payments/$PAY/verify" "$ADMIN" "{\"receivedAmount\":12000,\"receivedReference\":\"OM-VERIF-$SUF\"}"; check "vérification par Open Numeric" "$CODE" 200
req GET /subscriptions/me "$OWNER"; check "abonnement actif" "$(echo "$BODY" | j .state)" ACTIVE
req POST /farms "$OWNER" '{"name":"Ferme test","location":"Ouaga"}'; check "création de ferme (farms interroge billing)" "$CODE" 201; FARM=$(echo "$BODY" | j .id)
req POST "/farms/$FARM/batches" "$OWNER" '{"species":"BROILER","name":"Bande 1","initialCount":500,"startedOn":"2026-12-01"}'; check "création du lot" "$CODE" 201; BATCH=$(echo "$BODY" | j .id)
req POST "/farms/$FARM/members" "$OWNER" "{\"name\":\"Issa Agent\",\"phone\":\"$AGENT_PHONE\",\"role\":\"AGENT\",\"remuneration\":{\"amount\":30000,\"period\":\"MONTHLY\"}}"
check "ajout d'un agent (farms → auth crée le compte)" "$CODE" 201
AGENT_CODE=$(echo "$BODY" | j .accessCode)
AGENT=$(tok "$AGENT_PHONE" "$AGENT_CODE")
[ -n "$AGENT" ] && ok "l'agent se connecte avec le code remis une seule fois" || bad "connexion de l'agent" "pas de jeton"
AGENT_ID=$(curl -s $G/auth/me -H "Authorization: Bearer $AGENT" | j .id)

echo; echo "▶ 3. Événements entre services (Redis Streams)"
wait_for "notifications a reçu « membre ajouté » (farms → notifications)" bash -c "curl -s $G/notifications -H 'Authorization: Bearer $AGENT' | jq -e '.items|map(select(.kind==\"ADDED_TO_FARM\"))|length==1'"
wait_for "notifications a reçu « paiement vérifié » (billing → notifications)" bash -c "curl -s $G/notifications -H 'Authorization: Bearer $OWNER' | jq -e '.items|map(select(.kind==\"PAYMENT_VERIFIED\"))|length==1'"
req GET "/notifications/admin/sms?userId=$OWNER_ID" "$ADMIN"; check "SMS enregistré dans la boîte d'envoi (notifications → auth pour le numéro)" "$(echo "$BODY" | j '.items[0].status')" SENT
req POST /tasks "$OWNER" "{\"farmId\":\"$FARM\",\"title\":\"Nourrir le lot\",\"category\":\"FEEDING\",\"dueAt\":\"2026-12-30T08:00:00.000Z\",\"assigneeId\":\"$AGENT_ID\",\"batchId\":\"$BATCH\"}"; check "tâche assignée à l'agent (tasks → farms)" "$CODE" 201; TASK=$(echo "$BODY" | j .id)
wait_for "l'agent est prévenu de la tâche (tasks → notifications)" bash -c "curl -s $G/notifications -H 'Authorization: Bearer $AGENT' | jq -e '.items|map(select(.kind==\"TASK_ASSIGNED\"))|length==1'"
req GET /tasks/mine "$AGENT"; check "l'agent voit sa tâche" "$(echo "$BODY" | j '.items|length')" 1
req POST "/tasks/$TASK/complete" "$AGENT" '{}'; check "l'agent termine la tâche" "$CODE" 200
SUP_PHONE="73$(printf %06d $((RANDOM*30+RANDOM%30)))"
req POST "/farms/$FARM/members" "$OWNER" "{\"name\":\"Awa Superviseur\",\"phone\":\"$SUP_PHONE\",\"role\":\"SUPERVISOR\",\"remuneration\":{\"amount\":60000,\"period\":\"MONTHLY\"}}"; check "ajout d'un superviseur" "$CODE" 201
SUP=$(tok "$SUP_PHONE" "$(echo "$BODY" | j .accessCode)")
req POST /tasks "$OWNER" "{\"farmId\":\"$FARM\",\"title\":\"Peser le lot\",\"category\":\"WEIGHING\",\"dueAt\":\"2026-12-30T09:00:00.000Z\",\"assigneeId\":\"$AGENT_ID\",\"proofRequired\":true}"; PTASK=$(echo "$BODY" | j .id)
req POST "/tasks/$PTASK/complete" "$AGENT" '{}'; check "sans preuve, l'agent ne peut pas envoyer" "$CODE" 422
req POST "/tasks/$PTASK/complete" "$AGENT" '{"proof":{"note":"Pesé","count":20,"totalKg":30}}'; check "l'agent envoie la tâche avec preuve" "$(echo "$BODY" | j .task.status)" SUBMITTED
wait_for "le superviseur est prévenu de la tâche à valider (tasks → farms → notifications)" bash -c "curl -s $G/notifications -H 'Authorization: Bearer $SUP' | jq -e '.items|map(select(.kind==\"TASK_SUBMITTED\"))|length==1'"
wait_for "le propriétaire aussi" bash -c "curl -s $G/notifications -H 'Authorization: Bearer $OWNER' | jq -e '.items|map(select(.kind==\"TASK_SUBMITTED\"))|length==1'"
req POST "/tasks/$PTASK/review" "$SUP" '{"decision":"approve"}'; check "le superviseur valide" "$(echo "$BODY" | j .task.status)" DONE
req GET "/internal/farms/$FARM/managers" "$OWNER"; check "l'interne n'est pas exposé par la passerelle" "$CODE" 404

echo; echo "▶ 3b. Fichiers (passerelle → media, flux multipart, droits via farms)"
printf '\x89PNG\r\n\x1a\n%064d' 0 > "$LOGS/photo.png"
UP=$(curl -s -X POST "$G/media" -H "Authorization: Bearer $AGENT" -F "farmId=$FARM" -F "purpose=TASK_PROOF" -F "refType=TASK" -F "refId=$PTASK" -F "file=@$LOGS/photo.png;type=image/png")
MEDIA=$(echo "$UP" | j .id); check "l'agent envoie une photo par la passerelle" "$(echo "$UP" | j .kind)" IMAGE
curl -s "$G/media/$MEDIA/content" -H "Authorization: Bearer $SUP" -o "$LOGS/back.png"; cmp -s "$LOGS/photo.png" "$LOGS/back.png" && ok "le superviseur relit exactement la même photo" || bad "relecture de la photo" "contenu différent"
req GET "/media/$MEDIA/content"; check "sans jeton : refusé" "$CODE" 401
printf '<html><script>1</script></html>' > "$LOGS/faux.png"
check "un faux .png (HTML) est refusé" "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$G/media" -H "Authorization: Bearer $AGENT" -F "farmId=$FARM" -F "file=@$LOGS/faux.png;type=image/png")" 415
req POST /health/incidents "$AGENT" "{\"farmId\":\"$FARM\",\"category\":\"SYMPTOM\",\"severity\":\"HIGH\",\"title\":\"Poussins abattus\",\"batchId\":\"$BATCH\",\"affectedCount\":20}"; check "l'agent signale un incident grave (health → farms)" "$CODE" 201
wait_for "le propriétaire est prévenu (health → notifications)" bash -c "curl -s $G/notifications -H 'Authorization: Bearer $OWNER' | jq -e '.items|map(select(.kind==\"INCIDENT_HIGH\"))|length==1'"
req POST /health/care "$OWNER" "{\"farmId\":\"$FARM\",\"kind\":\"TREATMENT\",\"productName\":\"Produit saisi par l'éleveur\",\"withdrawalDays\":7,\"batchId\":\"$BATCH\"}"; check "soin saisi avec délai d'attente" "$CODE" 201
wait_for "analytics a compté les événements (tous services → analytics)" bash -c "curl -s '$G/analytics/farms/$FARM/activity' -H 'Authorization: Bearer $OWNER' | jq -e '.progress.tasksCreated==2 and .progress.tasksCompleted==2 and .progress.incidentsReported==1 and .progress.careRecorded==1'"
req GET /analytics/overview "$ADMIN"; check "indicateurs de la plateforme" "$(echo "$BODY" | j '.kpis.farmsCreated>=1')" true

echo; echo "▶ 3c. Production (passerelle → production → farms, billing, tasks, health)"
req POST /production/stock "$OWNER" "{\"farmId\":\"$FARM\",\"species\":\"BROILER\",\"name\":\"Aliment chair\",\"unit\":\"kg\",\"qty\":100,\"dailyUse\":20}"; check "article de stock créé (production → farms, billing)" "$CODE" 201; ITEM=$(echo "$BODY" | j .id)
req POST /production/events "$AGENT" "{\"farmId\":\"$FARM\",\"batchId\":\"$BATCH\",\"type\":\"FEEDING\",\"kg\":30,\"stockItemId\":\"$ITEM\"}"; check "l'agent note une distribution qui débite le stock" "$CODE" 201
req GET "/production/stock?farmId=$FARM" "$SUP"; check "le stock est passé à 70 kg" "$(echo "$BODY" | j '.[0].qty')" 70
req POST /production/events "$AGENT" "{\"farmId\":\"$FARM\",\"batchId\":\"$BATCH\",\"type\":\"WEIGHING\",\"avgWeightG\":640,\"sampleSize\":20}"; check "pesée enregistrée" "$CODE" 201
req GET "/production/batches/$BATCH/stats?farmId=$FARM" "$OWNER"; check "statistiques du lot (production → health)" "$(echo "$BODY" | j '.feedKg')" 30
req POST "/production/batches/$BATCH/protocol" "$AGENT" "{\"farmId\":\"$FARM\"}"; check "l'agent ne peut pas appliquer le protocole" "$CODE" 403
req POST "/production/batches/$BATCH/protocol" "$OWNER" "{\"farmId\":\"$FARM\",\"includePast\":true}"; check "protocole appliqué (production → tasks avec le jeton du propriétaire)" "$CODE" 201
check "des tâches ont bien été créées" "$(echo "$BODY" | j '.tasksCreated>5')" true
req POST "/production/batches/$BATCH/protocol" "$OWNER" "{\"farmId\":\"$FARM\"}"; check "un second protocole est refusé" "$CODE" 409

echo; echo "▶ 4. Finances, guides, droits (finance → health/billing/farms, content → farms)"
req POST /finance/sales "$OWNER" "{\"farmId\":\"$FARM\",\"kind\":\"ANIMALS\",\"label\":\"Poulets\",\"quantity\":100,\"unitPrice\":2500,\"batchId\":\"$BATCH\"}"; check "vente enregistrée" "$CODE" 201
check "avertissement de délai d'attente venu de health" "$(echo "$BODY" | j '.warnings|length>=1')" true
req GET "/finance/summary?farmId=$FARM" "$AGENT"; check "l'agent n'accède pas aux finances" "$CODE" 403
req GET /finance/payroll/proposal?farmId=$FARM\&month=2026-12 "$OWNER"; check "proposition de paie (finance → farms)" "$CODE" 200
req GET "/finance/summary?farmId=$FARM" "$ADMIN"; case "$CODE" in 403|404) ok "Open Numeric ne lit pas les finances d'une ferme";; *) bad "Open Numeric ne lit pas les finances" "code $CODE";; esac
req POST /content/guides "$ADMIN" '{"title":"Démarrage des poussins","summary":"Préparer le poulailler avant l arrivée","body":"Texte du guide : étapes pratiques, vérifications chaque jour.","topic":"HOUSING","species":"BROILER","ageFromDays":0,"ageToDays":60}'; GUIDE=$(echo "$BODY" | j .id); check "guide créé par Open Numeric" "$CODE" 201
req POST "/content/guides/$GUIDE/publish" "$ADMIN"; check "guide publié" "$CODE" 200
req GET "/content/recommended?farmId=$FARM" "$OWNER"; check "guide recommandé selon le lot (content → farms)" "$(echo "$BODY" | grep -c "$GUIDE")" 1
req GET /health/summary?farmId=$FARM "$OWNER"; check "synthèse santé" "$CODE" 200
req POST /ai/chat "$OWNER" "{\"message\":\"Bonjour\",\"farmId\":\"$FARM\"}"; echo "     (assistant : code $CODE — dépend de la joignabilité d'OpenRouter)"; AI_CODE=$CODE
req GET /ai/usage "$OWNER"; check "quota IA lu (ai-gateway → billing)" "$CODE" 200

echo; echo "▶ 5. Pannes et reprise"
pkill -f "dist/apps/tasks/" ; sleep 1
req GET /tasks/mine "$AGENT"; check "tasks arrêté : la passerelle répond 503 proprement" "$CODE" 503
req GET /farms "$OWNER"; check "…et le reste continue" "$CODE" 200
PORT=3005 TASKS_DATABASE_URL="$DB?schema=tasks" node dist/apps/tasks/src/main.js >"$LOGS/tasks.log" 2>&1 &
for _ in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:3005/health/live && break; sleep 0.5; done; sleep 4
req GET /tasks/mine "$AGENT"; check "tasks redémarré : de nouveau joignable" "$CODE" 200

echo; echo "▶ 6. Suppression d'une ferme (farms → tasks, health, analytics…)"
req DELETE "/farms/$FARM" "$OWNER"; check "suppression refusée tant qu'un lot est actif" "$CODE" 409
req POST /farms "$OWNER" '{"name":"Ferme 2"}'; check "seconde ferme" "$CODE" 201
req POST "/farms/$FARM/batches/$BATCH/close" "$OWNER" '{}'; check "clôture du lot" "$CODE" 200
req DELETE "/farms/$FARM" "$OWNER"; check "suppression de la 1re ferme (une autre existe)" "$CODE" 204
wait_for "analytics a gardé la trace (audit)" bash -c "curl -s '$G/analytics/audit?type=farms.farm.deleted&farmId=$FARM' -H 'Authorization: Bearer $ADMIN' | jq -e '.items|length==1'"
wait_for "ses données ont disparu (farms → tasks, via les événements)" bash -c "test \$(psql -h localhost -p 5433 -U postgres elevage -Atc \"select count(*) from tasks.tasks where \\\"farmId\\\"='$FARM'\") = 0"

echo; echo "▶ 7. Erreurs dans les journaux"
# Erreurs attendues pendant ce parcours : assistant non configuré (pas de clé OpenRouter) et service tasks volontairement arrêté.
ERR=$(grep -hiE "ERROR|unhandled" "$LOGS"/*.log 2>/dev/null | grep -vE "AiNotConfigured|assistant n’est pas encore configuré|Le service « tasks » est indisponible" | grep -E "^\[[0-9:.]+\] (ERROR|FATAL)|unhandled" | head -5)
[ -z "$ERR" ] && ok "aucune erreur inattendue dans les journaux des services" || bad "erreurs inattendues dans les journaux" "$(echo "$ERR" | cut -c1-200)"
echo; echo "Résultat : $pass réussis, $fail en échec (assistant IA : code $AI_CODE)"
[ "$fail" -eq 0 ]
