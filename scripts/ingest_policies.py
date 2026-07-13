#!/usr/bin/env python3
"""One-shot ingestion of data/policies/*.txt into Hydra DB.

Safe to re-run: uses upsert=True on upload.knowledge. One sub-tenant per
payer, inferred from the filename prefix (aetna_, uhc_, cigna_, bcbs_, cms_).
Polls upload.verify_processing until indexing_status == "completed" before
returning, per CLAUDE.md ("failing to poll causes empty-results bugs at demo
time").
"""

import os
import sys
import time
from pathlib import Path

try:
    from hydra_db import HydraClient  # hydra-db-python SDK
except ImportError:
    print("hydra-db-python not installed. Run: pip install hydra-db-python", file=sys.stderr)
    sys.exit(1)

POLICIES_DIR = Path(__file__).parent.parent / "data" / "policies"

# Filename prefix -> Hydra sub-tenant id. Keep in sync with scripts/seed.sql
# payers.hydra_sub_tenant_id — this is the ONLY place besides seed.sql that
# should know this mapping.
PREFIX_TO_SUB_TENANT = {
    "aetna": "aetna",
    "uhc": "uhc",
    "cigna": "cigna",
    "bcbs": "bcbs",
    "cms": "cms-medicare",
}

POLL_INTERVAL_SECONDS = 2
MAX_POLL_ATTEMPTS = 30


def sub_tenant_for(filename: str) -> str | None:
    prefix = filename.split("_", 1)[0]
    return PREFIX_TO_SUB_TENANT.get(prefix)


def main() -> None:
    api_key = os.environ.get("HYDRA_DB_API_KEY")
    tenant_id = os.environ.get("HYDRA_TENANT_ID", "denial-loop")
    if not api_key:
        print("HYDRA_DB_API_KEY is not set", file=sys.stderr)
        sys.exit(1)

    client = HydraClient(api_key=api_key, tenant_id=tenant_id)

    if not POLICIES_DIR.exists():
        print(f"No policies directory at {POLICIES_DIR}", file=sys.stderr)
        sys.exit(1)

    txt_files = sorted(POLICIES_DIR.glob("*.txt"))
    if not txt_files:
        print(f"No .txt policy files found in {POLICIES_DIR}")
        return

    for path in txt_files:
        sub_tenant_id = sub_tenant_for(path.stem)
        if not sub_tenant_id:
            print(f"  skip {path.name}: no payer prefix match")
            continue

        content = path.read_text(encoding="utf-8")
        title = path.stem.replace("_", " ")

        print(f"  ingesting {path.name} -> sub_tenant={sub_tenant_id}")
        upload = client.upload.knowledge(
            sub_tenant_id=sub_tenant_id,
            title=title,
            content=content,
            upsert=True,
        )
        upload_id = upload["upload_id"]

        for attempt in range(MAX_POLL_ATTEMPTS):
            status = client.upload.verify_processing(
                sub_tenant_id=sub_tenant_id,
                upload_id=upload_id,
            )
            indexing_status = status["indexing_status"]
            if indexing_status == "completed":
                print(f"    indexed ({attempt + 1} poll(s))")
                break
            if indexing_status == "failed":
                print(f"    FAILED indexing for {path.name}", file=sys.stderr)
                break
            time.sleep(POLL_INTERVAL_SECONDS)
        else:
            print(f"    TIMED OUT waiting for indexing of {path.name}", file=sys.stderr)

    print("Done.")


if __name__ == "__main__":
    main()
