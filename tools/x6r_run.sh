#!/bin/sh
# Runs the whole sixth-expansion pipeline. Finished work is reused. Pass --keep-raw to keep downloaded source models.
set -e
cd "$(dirname "$0")/.."
[ "$1" = "--keep-raw" ] && export KEEP=1
[ -f work/x6r/next-200.json ] || python3 tools/x6r_pick.py
python3 tools/x6r_fetch.py dex
node tools/x6r_models.mjs run
node tools/x6r_models.mjs fill
node tools/x6r_models.mjs sheets > /dev/null
node tools/x6r_evos.mjs
SHOW=1 node tools/x6r_gen.mjs > work/x6r/roster.txt
tail -8 work/x6r/roster.txt
SHOW=1 node tools/x6r_learn.mjs > work/x6r/learn.txt
python3 tools/x6r_cries.py
node tools/x6r_extra.mjs
node tools/x6r_report.mjs
node tools/x6r_preview.mjs art
node tools/x6r_check.mjs
[ "$1" = "--keep-raw" ] || node tools/x6r_models.mjs clean
