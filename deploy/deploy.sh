#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────
# نشر نسخة جديدة من سبيكة مع التراجع التلقائي عند الفشل.
#
# الاستخدام:  ./deploy.sh <IMAGE_TAG>
#
# الخطوات:
#   1. سحب الصورة الجديدة (إن فشل: لا يتغير شيء)
#   2. نسخة احتياطية كاملة من قاعدة البيانات
#   3. تطبيق تحديثات قاعدة البيانات (إن فشلت: استعادة النسخة الاحتياطية)
#   4. تشغيل النسخة الجديدة وفحص /api/health
#   5. إن فشل الفحص: استعادة قاعدة البيانات وتشغيل النسخة السابقة
# ──────────────────────────────────────────────────────────────────────
set -Eeuo pipefail

NEW_TAG="${1:?usage: deploy.sh <image-tag>}"
cd "$(dirname "$0")"

[[ -f .env ]] || { echo "missing .env (copy .env.example)"; exit 1; }
# قراءة .env سطراً بسطر (بصيغة Docker Compose، وليس كسكربت shell)
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
  key="${line%%=*}"
  value="${line#*=}"
  value="${value%\"}"; value="${value#\"}"
  [[ -v "$key" ]] || export "$key=$value"
done <.env

STATE_DIR=.deploy
BACKUP_DIR=backups
HEALTH_TRIES="${HEALTH_TRIES:-30}"
HEALTH_INTERVAL="${HEALTH_INTERVAL:-2}"
KEEP_BACKUPS="${KEEP_BACKUPS:-14}"
mkdir -p "$STATE_DIR" "$BACKUP_DIR"

PREV_TAG="$(cat "$STATE_DIR/current_tag" 2>/dev/null || true)"
BACKUP_FILE=""
MIGRATED=0

log() { echo "[deploy $(date -u +%FT%TZ)] $*"; }
compose() { docker compose "$@"; }
psql_db() { compose exec -T db psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"; }

health() {
  local i
  for ((i = 1; i <= HEALTH_TRIES; i++)); do
    if curl -fsS "http://127.0.0.1:${APP_PORT:-3000}/api/health" 2>/dev/null | grep -q '"ok"'; then
      return 0
    fi
    sleep "$HEALTH_INTERVAL"
  done
  return 1
}

restore_db() {
  [[ -n "$BACKUP_FILE" && "$MIGRATED" == 1 ]] || return 0
  log "restoring database from $BACKUP_FILE"
  compose stop app >/dev/null 2>&1 || true
  psql_db -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
  psql_db <"$BACKUP_FILE"
}

rollback() {
  log "❌ deploy of $NEW_TAG failed: $1"
  compose logs --tail=50 app 2>/dev/null || true
  restore_db
  if [[ -n "$PREV_TAG" ]]; then
    log "↩️  rolling back to $PREV_TAG"
    IMAGE_TAG="$PREV_TAG" compose up -d app
    if health; then
      log "rollback succeeded, $PREV_TAG is live again"
    else
      log "🚨 ROLLBACK FAILED: manual action required"
      exit 2
    fi
  else
    log "no previous version to roll back to (first deploy)"
    compose stop app || true
  fi
  exit 1
}

log "deploying $NEW_TAG (current: ${PREV_TAG:-none})"

# 1) سحب الصورة
if [[ "${SKIP_PULL:-0}" != 1 ]]; then
  docker pull "$IMAGE:$NEW_TAG" || { log "pull failed, nothing changed"; exit 1; }
fi

# 2) قاعدة البيانات + نسخة احتياطية
compose up -d --wait db
BACKUP_FILE="$BACKUP_DIR/$(date -u +%Y%m%dT%H%M%SZ)-before-$NEW_TAG.sql"
compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner >"$BACKUP_FILE"
log "backup saved: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
find "$BACKUP_DIR" -name '*.sql' | sort -r | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --

# 3) تحديثات قاعدة البيانات
MIGRATED=1
IMAGE_TAG="$NEW_TAG" compose run --rm --no-deps app prisma migrate deploy || rollback "database migration"
IMAGE_TAG="$NEW_TAG" compose run --rm --no-deps app node prisma/seed.mjs || rollback "seed"

# 4) تشغيل النسخة الجديدة وفحصها
IMAGE_TAG="$NEW_TAG" compose up -d app || rollback "container start"
health || rollback "health check did not pass"

echo "$NEW_TAG" >"$STATE_DIR/current_tag"
[[ -n "$PREV_TAG" ]] && echo "$PREV_TAG" >"$STATE_DIR/previous_tag"
log "✅ $NEW_TAG is live"
docker image prune -f >/dev/null 2>&1 || true
