#!/usr/bin/env bash
# Exits (and so notifies Claude) only when the Codex spec run needs attention:
#   runner stopped/finished, a spec STOPPED, no activity for 45 min (stall), or the sandbox broke.
LOGDIR=/home/shumail/Ai-Interviewer/docs/planning/codex-run
STALL_MIN=${STALL_MIN:-45}
START_LINES=$(wc -l < "$LOGDIR/run.log")  # only react to log lines written after the watchdog started
while true; do
  if ! pgrep -f "scripts/codex-run-specs.sh" >/dev/null; then
    echo "ALERT runner not running. Last log lines:"; tail -4 "$LOGDIR/run.log"; exit 1
  fi
  if tail -n +$((START_LINES+1)) "$LOGDIR/run.log" | grep -q "STOPPED after"; then
    echo "ALERT a spec STOPPED:"; grep "STOPPED after" "$LOGDIR/run.log" | tail -1; exit 1
  fi
  if ! bwrap --ro-bind / / true 2>/dev/null; then
    echo "ALERT Codex sandbox broken (bwrap fails; sysctl reset?)"; exit 1
  fi
  newest=$(find "$LOGDIR" -maxdepth 1 -type f -newermt "-${STALL_MIN} minutes" | head -1)
  if [ -z "$newest" ]; then
    echo "ALERT no Codex activity for ${STALL_MIN} min (possible hang). Last log lines:"; tail -3 "$LOGDIR/run.log"; exit 1
  fi
  sleep 60
done
