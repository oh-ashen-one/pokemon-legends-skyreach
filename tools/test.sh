#!/bin/sh
# Runs the full test suite. Usage: npm test
cd "$(dirname "$0")/.."
fail=0
node tools/measure_map.mjs || fail=1
for t in play flow bossrun x2play x2ui x2jump x2roster; do
  echo "== $t"; node tools/shoot.mjs tools/scen/$t.mjs artifacts/test/$t > /tmp/poke-$t.log 2>&1 || fail=1
  grep -E "FAIL|ERROR|ALL PASSED" /tmp/poke-$t.log; grep -q FAIL /tmp/poke-$t.log && fail=1
done
[ $fail = 0 ] && echo "ALL SUITES PASSED" || { echo "SOME TESTS FAILED"; exit 1; }
