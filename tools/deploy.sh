#!/bin/sh
# Publishes only the built game (index.html and assets/) to the gh-pages branch for GitHub Pages.
# Usage: npm run build && sh tools/deploy.sh
set -e
cd "$(dirname "$0")/.."
REMOTE=$(git remote get-url origin)
REV=$(git rev-parse --short HEAD)
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
SRC=$(pwd)
cd "$OUT"
git init -q -b gh-pages
if git ls-remote --exit-code --heads "$REMOTE" gh-pages >/dev/null; then git fetch -q --depth 1 "$REMOTE" gh-pages; git reset -q --soft FETCH_HEAD; fi
cp "$SRC/index.html" .
cp -R "$SRC/assets" assets
find . -name .DS_Store -delete
touch .nojekyll
git add -A
git commit -q -m "Publish build $REV" || { echo "Nothing to publish"; exit 0; }
git push -q "$REMOTE" gh-pages
echo "Published build $REV"
