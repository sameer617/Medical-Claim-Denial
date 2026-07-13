# Denial Loop

AI Agent for Medical Claim Denial Appeals — reads a denial letter, retrieves
supporting policy evidence, scores whether the appeal is worth fighting,
drafts a cited appeal letter, and records outcomes so future drafts get
smarter.

See `.claude/CLAUDE.md` for full architecture, stack, and build rules.

## Quick start

```bash
pnpm install
cp .env.example .env            # fill in secrets from the shared vault

pnpm --filter web dev           # frontend on :5173
insforge functions dev          # edge functions on :7130

python scripts/ingest_policies.py
psql "$INSFORGE_DB_URL" -f scripts/seed.sql

bash scripts/smoke.sh           # sanity-check every edge function
bash scripts/check_golden.sh    # regression-check /extract prompt
```

## Deploy

```bash
pnpm --filter web build
insforge deploy
```
