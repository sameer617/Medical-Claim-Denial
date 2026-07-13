#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_DIR="$ROOT_DIR/dist/insforge-functions"
STAGE_DIR="$ROOT_DIR/dist/insforge-staging"
CLI=(npx -y @insforge/cli --yes)
ESBUILD=(npx -y esbuild)

if [[ $# -gt 0 ]]; then
  SLUGS=("$@")
else
  SLUGS=(extract research score draft regenerate outcome seed)
fi

rm -rf "$BUILD_DIR" "$STAGE_DIR"
mkdir -p "$BUILD_DIR" "$STAGE_DIR/functions" "$STAGE_DIR/.insforge"

cp "$ROOT_DIR/.insforge/project.json" "$STAGE_DIR/.insforge/project.json"
if [[ -f "$ROOT_DIR/insforge.toml" ]]; then
  cp "$ROOT_DIR/insforge.toml" "$STAGE_DIR/insforge.toml"
fi

for slug in "${SLUGS[@]}"; do
  entry="$ROOT_DIR/functions/$slug/index.ts"
  bundle="$BUILD_DIR/$slug.mjs"
  stage_file="$STAGE_DIR/functions/$slug.ts"

  if [[ ! -f "$entry" ]]; then
    echo "Skipping $slug: missing $entry" >&2
    continue
  fi

  echo "==> Bundling $slug"
  "${ESBUILD[@]}" "$entry" \
    --bundle \
    --format=esm \
    --platform=node \
    --external:npm:@insforge/sdk \
    --outfile="$bundle"

  cp "$bundle" "$stage_file"

  echo "==> Deploying $slug"
  pushd "$STAGE_DIR" >/dev/null
  "${CLI[@]}" functions deploy "$slug" --file "functions/$slug.ts"
  popd >/dev/null
done

echo "Done. Bundled functions live in $BUILD_DIR"
