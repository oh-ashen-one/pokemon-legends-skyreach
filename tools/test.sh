#!/bin/sh
# Runs the full test suite. Usage: npm test
cd "$(dirname "$0")/.."
fail=0
node tools/measure_map.mjs || fail=1
for t in play flow bossrun x2play x2ui x2jump x2roster x3evo x3world x3combat x3story x3pad x3jump x4diff x4nuz x4fix x4fix2 x4roster x4story x4post x4world x4jump x6battle x6input x6roster x6gfx; do
  echo "== $t"; node tools/shoot.mjs tools/scen/$t.mjs artifacts/test/$t > /tmp/poke-$t.log 2>&1 || fail=1
  grep -E "FAIL|ERROR|ALL PASSED" /tmp/poke-$t.log; grep -qE "FAIL([^E]|$)" /tmp/poke-$t.log && fail=1
done
echo "== x3_platform"; node tools/x3_platform.mjs > /tmp/poke-platform.log 2>&1 || fail=1; grep -E "FAIL|ALL PASSED" /tmp/poke-platform.log
echo "== x4_launch"; node tools/x4_launch.mjs > /tmp/poke-launch.log 2>&1 || fail=1; grep -E "FAIL|ALL PASSED" /tmp/poke-launch.log
echo "== x6_coop"; node tools/x6_coop.mjs artifacts/test/x6coop > /tmp/poke-coop.log 2>&1 || fail=1; grep -E "FAIL|ERROR|ALL PASSED" /tmp/poke-coop.log
[ $fail = 0 ] && echo "ALL SUITES PASSED" || { echo "SOME TESTS FAILED"; exit 1; }
