#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$REPO_ROOT/games/openkrillion"
UPSTREAM_URL="${UPSTREAM_URL:-https://github.com/VulcanEon/openkrillion.com-service.git}"
NODE_BIN="${NODE_BIN:-node}"

if ! command -v "$NODE_BIN" >/dev/null 2>&1; then
  echo "Node.js is required to render the OpenKrillion static entrypoint." >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Cloning $UPSTREAM_URL ..."
git clone --depth 1 "$UPSTREAM_URL" "$TMP_DIR/upstream" >/dev/null 2>&1
UPSTREAM_SHA="$(git -C "$TMP_DIR/upstream" rev-parse --short HEAD)"

mkdir -p "$DEST"

if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete \
    --exclude='.git' \
    --exclude='.github' \
    "$TMP_DIR/upstream/" "$DEST/"
else
  find "$DEST" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  cp -a "$TMP_DIR/upstream/." "$DEST/"
  rm -rf "$DEST/.git" "$DEST/.github"
fi

"$NODE_BIN" "$REPO_ROOT/scripts/render-openkrillion.mjs" "$DEST"

echo "Synced openkrillion @ $UPSTREAM_SHA"
