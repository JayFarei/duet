#!/bin/sh
# Retry of the main baseline: the first attempt hit a runner launch failure (Mach -308), PR runner still winding down.
OUT=/Users/jayfarei/Development/duet-pr248/.review
cd /Users/jayfarei/Development/duet-main-baseline
E2E_SITE_PORT=3142 DUO_UDID=6E0F2BC5-873E-4B6C-BB6C-779BDF7173A4 tools/e2e/run.sh --md "$OUT/main-e2e.md" >"$OUT/main-e2e.log" 2>&1; echo $? >"$OUT/main.exit"
sleep 20
xcrun simctl shutdown 6E0F2BC5-873E-4B6C-BB6C-779BDF7173A4
echo finished >"$OUT/sims.done"
