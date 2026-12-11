#!/bin/sh
# 3140 is held by tailscaled (tailscale serve), so next dev -H 0.0.0.0 cannot bind it: site on 3142.
# Runs the Duo Lab matrix sequentially: PR worktree, then main baseline. Refuses to run if the ports are taken.
UDID=6E0F2BC5-873E-4B6C-BB6C-779BDF7173A4
OUT=/Users/jayfarei/Development/duet-pr248/.review
free() { ! lsof -nP -iTCP:3142 -iTCP:3141 -sTCP:LISTEN >/dev/null 2>&1; }
one() {
  name=$1; dir=$2
  i=0; until free; do i=$((i+1)); [ $i -gt 60 ] && { echo "$name: ports busy" >"$OUT/$name.exit"; return; }; sleep 5; done
  (cd "$dir" && E2E_SITE_PORT=3142 DUO_UDID=$UDID tools/e2e/run.sh --md "$OUT/$name-e2e.md" >"$OUT/$name-e2e.log" 2>&1; echo $? >"$OUT/$name.exit")
}
one pr248 /Users/jayfarei/Development/duet-pr248
one main /Users/jayfarei/Development/duet-main-baseline
xcrun simctl shutdown $UDID
echo finished >"$OUT/sims.done"
