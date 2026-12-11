#!/bin/sh
# Disambiguates the PR-only FAIL/BLOCKED steps: alternate PR and main on the affected scenarios.
UDID=6E0F2BC5-873E-4B6C-BB6C-779BDF7173A4; OUT=/Users/jayfarei/Development/duet-pr248/.review
stopr() { for p in $(pgrep -f "xcodebuild test-without-building -xctestrun /Users/jayfarei/Development/duet-(pr248|main-baseline)/"); do kill $p; done; sleep 15; }
stopr
for round in 1 2; do
for pair in pr248:/Users/jayfarei/Development/duet-pr248 main:/Users/jayfarei/Development/duet-main-baseline; do
  n=${pair%%:*}; d=${pair#*:}
  (cd $d && E2E_SITE_PORT=3142 DUO_UDID=$UDID tools/e2e/run.sh --only split,split-turn,live-default,live-full --md "$OUT/rerun$round-$n.md" >"$OUT/rerun$round-$n.log" 2>&1; echo $? >"$OUT/rerun$round-$n.exit")
  stopr
done; done
xcrun simctl shutdown $UDID
echo finished >"$OUT/rerun.done"
