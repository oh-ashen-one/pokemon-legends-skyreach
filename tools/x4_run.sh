#!/bin/sh
# Runs the whole fourth-expansion pipeline. Finished work is reused. Pass --keep-raw to keep downloaded GLBs.
set -e
cd "$(dirname "$0")/.."
python3 tools/x4_fetch.py items
python3 tools/x4_fetch.py dex
node tools/x4_models.mjs run
node tools/x4_models.mjs fill
node tools/x4_models.mjs sheets > /dev/null
node tools/x4_evos.mjs
SHOW=1 node tools/x4_gen.mjs > work/x4/roster.txt
tail -7 work/x4/roster.txt
SHOW=1 node tools/x4_learn.mjs > work/x4/learn.txt
python3 tools/x4_cries.py
node tools/x4_report.mjs
node tools/x4_preview.mjs art
node tools/x4_check.mjs
[ "$1" = "--keep-raw" ] || node tools/x4_models.mjs clean
