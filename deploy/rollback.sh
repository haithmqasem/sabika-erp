#!/usr/bin/env bash
# تراجع يدوي إلى النسخة السابقة (أو نسخة محددة): ./rollback.sh [IMAGE_TAG]
# ملاحظة: لا يستعيد قاعدة البيانات. لاستعادتها استخدم ملفاً من مجلد backups (انظر docs/DEPLOYMENT.md).
set -Eeuo pipefail
cd "$(dirname "$0")"
TAG="${1:-$(cat .deploy/previous_tag 2>/dev/null || true)}"
[[ -n "$TAG" ]] || { echo "no previous version recorded"; exit 1; }
SKIP_PULL=1 exec ./deploy.sh "$TAG"
