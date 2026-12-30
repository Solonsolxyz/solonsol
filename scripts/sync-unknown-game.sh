#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$REPO_ROOT/games/unknown-game"
UPSTREAM_URL="${UPSTREAM_URL:-https://github.com/kevintngo/unknown-game.git}"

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

python3 "$REPO_ROOT/scripts/apply-unknown-game-overlay.py" "$DEST"

echo "Synced unknown-game @ $UPSTREAM_SHA"
