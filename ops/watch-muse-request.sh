#!/usr/bin/env bash
# Optional always-on LINUX/VM watcher (NOT home-PC path).
# Polls GitHub MUSE-REQUEST.md; on change POSTs Cursor Automation webhook.
# Requires: gh auth, curl, python3, env CURSOR_AUTOMATION_WEBHOOK_URL + CURSOR_AUTOMATION_WEBHOOK_KEY
# Prefer GitHub Action muse-wake.yml over this when secrets are on the repo.
set -euo pipefail

REPO="${REPO:-publicw-dev/later-proposal-proto}"
PATH_IN_REPO="${PATH_IN_REPO:-MUSE-REQUEST.md}"
STATE_FILE="${STATE_FILE:-$(dirname "$0")/.muse-request.sha}"
INTERVAL_SEC="${INTERVAL_SEC:-60}"

if [[ -z "${CURSOR_AUTOMATION_WEBHOOK_URL:-}" || -z "${CURSOR_AUTOMATION_WEBHOOK_KEY:-}" ]]; then
  echo "FATAL: set CURSOR_AUTOMATION_WEBHOOK_URL and CURSOR_AUTOMATION_WEBHOOK_KEY" >&2
  exit 1
fi

get_sha() {
  gh api "repos/${REPO}/contents/${PATH_IN_REPO}" --jq .sha 2>/dev/null || true
}

get_excerpt() {
  gh api "repos/${REPO}/contents/${PATH_IN_REPO}" --jq .content 2>/dev/null \
    | tr -d '\n' | base64 -d 2>/dev/null \
    | awk '/^## 처리/{exit} {print}' \
    | head -c 1200 || true
}

prev=""
if [[ -f "$STATE_FILE" ]]; then
  prev="$(tr -d '\n' < "$STATE_FILE")"
fi
init="$(get_sha)"
if [[ -n "$init" && -z "$prev" ]]; then
  printf '%s' "$init" > "$STATE_FILE"
  prev="$init"
fi
echo "MUSE_WATCH_ARMED interval=${INTERVAL_SEC}s sha=${prev:-none} repo=${REPO}"

while true; do
  sleep "$INTERVAL_SEC"
  sha="$(get_sha)"
  if [[ -z "$sha" ]]; then
    echo "MUSE_WATCH_SKIP no_file_or_auth"
    continue
  fi
  if [[ "$sha" == "$prev" ]]; then
    continue
  fi

  excerpt="$(get_excerpt)"
  export MUSE_SHA="$sha" MUSE_EXCERPT="$excerpt" MUSE_PATH="$PATH_IN_REPO"
  body="$(python3 - <<'PY'
import json, os
excerpt = os.environ.get("MUSE_EXCERPT", "").strip()
sha = os.environ["MUSE_SHA"]
path = os.environ.get("MUSE_PATH", "MUSE-REQUEST.md")
context = (
  f"MUSE-REQUEST.md changed (VM watch). Source of truth: {path}. "
  f"blob_sha={sha}. If ## 처리 covers this request, noop. Else implement, Pages, ## 처리, email [당일권].\n\n"
  f"Excerpt:\n{excerpt}"
)
print(json.dumps({"context": context, "sha": sha, "source": "watch-muse-request.sh"}, ensure_ascii=False))
PY
)"

  http="$(curl -sS -o /tmp/muse-watch-webhook.txt -w '%{http_code}' \
    --request POST \
    --url "$CURSOR_AUTOMATION_WEBHOOK_URL" \
    --header "Authorization: Bearer ${CURSOR_AUTOMATION_WEBHOOK_KEY}" \
    --header 'Content-Type: application/json' \
    --data "$body" || echo "000")"
  echo "MUSE_WATCH_WAKE sha=$sha http=$http"
  head -c 500 /tmp/muse-watch-webhook.txt 2>/dev/null || true
  echo
  printf '%s' "$sha" > "$STATE_FILE"
  prev="$sha"
done
