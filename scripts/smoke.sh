#!/usr/bin/env bash
# Calls each edge function with a fixture payload and greps the response.
# Run after every significant backend change. Requires `insforge functions dev`
# running locally (default http://localhost:7130) or FUNCTIONS_BASE_URL set.
#
# This is NOT a replacement for the golden-letter regression check — see
# scripts/check_golden.sh for that. This script only verifies each endpoint
# is reachable and returns the {ok:true|false} envelope shape.

set -euo pipefail

BASE_URL="${FUNCTIONS_BASE_URL:-http://localhost:7130}"
GOLDEN_LETTER="$(cat "$(dirname "$0")/../data/denials/golden.txt")"

pass=0
fail=0

check() {
  local name="$1"
  local path="$2"
  local payload="$3"
  local expect_pattern="$4"

  echo "--- $name ($path) ---"
  local response
  response="$(curl -sS -X POST "${BASE_URL}${path}" \
    -H "Content-Type: application/json" \
    -d "$payload" || echo '{"ok":false,"error":"curl failed"}')"

  echo "$response" | head -c 500
  echo ""

  if echo "$response" | grep -q "$expect_pattern"; then
    echo "PASS"
    pass=$((pass + 1))
  else
    echo "FAIL: expected to find '$expect_pattern'"
    fail=$((fail + 1))
  fi
  echo ""
}

# 1 = aetna, matches data/denials/golden.txt
EXTRACT_PAYLOAD=$(python3 -c "import json,sys; print(json.dumps({'letter_text': sys.stdin.read(), 'payer_id': 1}))" <<< "$GOLDEN_LETTER")
check "extract" "/extract" "$EXTRACT_PAYLOAD" '"ok":true'

check "research" "/research" '{"denial_id":1}' '"ok"'

check "score" "/score" '{"denial_id":1,"evidence":[]}' '"ok"'

check "draft" "/draft" '{"denial_id":1}' '"ok"'

check "regenerate" "/regenerate" '{"appeal_id":1,"hint":"shorten it"}' '"ok"'

check "outcome" "/outcome" '{"appeal_id":1,"result":"overturned","notes":"smoke test"}' '"ok"'

check "seed" "/seed" '{}' '"ok"'

echo "=== Summary: $pass passed, $fail failed ==="
if [ "$fail" -gt 0 ]; then
  exit 1
fi
