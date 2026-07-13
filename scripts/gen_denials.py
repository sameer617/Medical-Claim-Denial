#!/usr/bin/env python3
"""Optional: generate additional synthetic denial letters via the LLM gateway.

The 15 letters checked into data/denials/ (including golden.txt) are enough
for the demo and were written by hand for CARC-code coverage across all 5
payers — you do not need to run this script to have a working demo.

Use this only if you want MORE variety for a live "extract a fresh denial"
demo moment. Calls the same Model Gateway used by the edge functions
(LLM_BASE_URL / LLM_MODEL / INSFORGE_API_KEY), never Anthropic directly.
"""

import json
import os
import sys
from pathlib import Path
from urllib import request

DENIALS_DIR = Path(__file__).parent.parent / "data" / "denials"

PAYERS = ["aetna", "uhc", "cigna", "bcbs", "cms-medicare"]
CARC_SCENARIOS = {
    "50": "medical necessity denial for a surgical or therapy service",
    "97": "bundling denial citing NCCI edits between two CPT codes",
    "197": "prior authorization absent for imaging or infusion therapy",
    "16": "claim lacks required supporting documentation",
    "29": "timely filing limit expired",
    "119": "annual benefit maximum reached",
}

SYSTEM_PROMPT = """You write realistic, synthetic medical claim denial letters for a payer, for
testing purposes only. Include a claim number, patient name (fictional), member/Medicare ID
(fictional), date of service, CPT and ICD-10 codes, a CARC code, and a billed amount. Plain text,
formatted like a real payer letter. No real patient data."""


def call_llm(payer: str, carc: str, scenario: str) -> str:
    base_url = os.environ["LLM_BASE_URL"]
    model = os.environ["LLM_MODEL"]
    api_key = os.environ["INSFORGE_API_KEY"]

    body = json.dumps(
        {
            "model": model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": f"Write a denial letter from payer '{payer}' for CARC {carc}: {scenario}.",
                },
            ],
            "temperature": 0.7,
        }
    ).encode("utf-8")

    req = request.Request(
        f"{base_url}/chat/completions",
        data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method="POST",
    )
    with request.urlopen(req) as resp:
        data = json.load(resp)
    return data["choices"][0]["message"]["content"]


def main() -> None:
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 5
    DENIALS_DIR.mkdir(parents=True, exist_ok=True)

    existing = list(DENIALS_DIR.glob("gen_*.txt"))
    start_index = len(existing) + 1

    for i in range(count):
        payer = PAYERS[i % len(PAYERS)]
        carc, scenario = list(CARC_SCENARIOS.items())[i % len(CARC_SCENARIOS)]
        letter = call_llm(payer, carc, scenario)

        out_path = DENIALS_DIR / f"gen_{start_index + i:03d}_{payer}_{carc}.txt"
        out_path.write_text(letter, encoding="utf-8")
        print(f"wrote {out_path.name}")


if __name__ == "__main__":
    main()
