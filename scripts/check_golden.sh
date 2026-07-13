#!/usr/bin/env bash
# Regression check: /extract on data/denials/golden.txt must still produce
# fields matching data/denials/golden.expected.json. If this drifts, the
# extraction prompt regressed — see CLAUDE.md "Testing" section.

set -euo pipefail

BASE_URL="${FUNCTIONS_BASE_URL:-http://localhost:7130}"
DIR="$(dirname "$0")/../data/denials"

GOLDEN_LETTER="$(cat "$DIR/golden.txt")"
PAYLOAD=$(python3 -c "import json,sys; print(json.dumps({'letter_text': sys.stdin.read(), 'payer_id': 1}))" <<< "$GOLDEN_LETTER")

RESPONSE="$(curl -sS -X POST "${BASE_URL}/extract" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD")"

python3 - "$RESPONSE" "$DIR/golden.expected.json" <<'PYEOF'
import json
import sys

response = json.loads(sys.argv[1])
if not response.get("ok"):
    print(f"FAIL: /extract returned ok=false: {response.get('error')}")
    sys.exit(1)

actual = response["data"]
with open(sys.argv[2]) as f:
    expected = json.load(f)

mismatches = []
for key, expected_value in expected.items():
    actual_value = actual.get(key)
    if isinstance(expected_value, list):
        if sorted(actual_value or []) != sorted(expected_value):
            mismatches.append(f"{key}: expected {expected_value}, got {actual_value}")
    elif isinstance(expected_value, (int, float)):
        if abs(float(actual_value or 0) - float(expected_value)) > 0.01:
            mismatches.append(f"{key}: expected {expected_value}, got {actual_value}")
    else:
        if str(actual_value).strip().lower() != str(expected_value).strip().lower():
            mismatches.append(f"{key}: expected {expected_value!r}, got {actual_value!r}")

if mismatches:
    print("FAIL: golden extraction drifted:")
    for m in mismatches:
        print(f"  - {m}")
    sys.exit(1)

print("PASS: golden extraction matches expected fields")
PYEOF
