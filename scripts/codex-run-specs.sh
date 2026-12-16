#!/usr/bin/env bash
# Runs Codex (gpt-6.2-sol) on each spec in order, then verifies independently.
# Heavy specs -> high effort, others -> medium. Stops on a spec that cannot pass its gates.
set -uo pipefail
ROOT=/home/shumail/Ai-Interviewer
LOGDIR=$ROOT/docs/planning/codex-run
mkdir -p "$LOGDIR"
RUNLOG=$LOGDIR/run.log
START=${1:-01}
END=${2:-34}
log() { echo "[$(date '+%F %T')] $*" | tee -a "$RUNLOG"; }

snapshot() { # record full working-tree state as a git tree object (no commits, no refs)
  local idx; idx=$(mktemp); cp "$ROOT/.git/index" "$idx" 2>/dev/null
  (cd "$ROOT" && GIT_INDEX_FILE="$idx" git add -A >/dev/null 2>&1 && GIT_INDEX_FILE="$idx" git write-tree); rm -f "$idx"
}

gates() { # $1 = spec number; prints failures to stdout, returns nonzero on failure
  local n=$1 ok=0 out
  run() { local name=$1; shift; out=$("$@" 2>&1); local rc=$?; if [ $rc -ne 0 ]; then echo "=== GATE FAILED: $name ==="; echo "$out" | tail -60; ok=1; fi; }
  run "server typecheck" bash -c "cd $ROOT/server && npm run typecheck"
  run "server unit tests" bash -c "cd $ROOT/server && npm test"
  run "server build" bash -c "cd $ROOT/server && npm run build"
  run "client typecheck" bash -c "cd $ROOT/client && npx tsc -b"
  run "client lint" bash -c "cd $ROOT/client && npm run lint"
  run "client unit tests" bash -c "cd $ROOT/client && npm test"
  run "client build" bash -c "cd $ROOT/client && npm run build"
  if [ "$n" -ge 64 ] && [ "$n" -le 75 ]; then
    # Round-4 redesign: screenshots change on purpose; functional e2e assertions still gate. Spec 76 reviews baselines.
    run "e2e" bash -c "cd $ROOT/client && npx playwright test --update-snapshots"
  elif [ "$n" -ge 33 ]; then run "e2e" bash -c "cd $ROOT/client && npx playwright test"; fi
  run "spec validator" bash -c "python3 /home/shumail/.claude/skills/plan-project/scripts/validate-specs.py $ROOT/specs | grep -q ' 0 error(s)'"
  local f; f=$(ls "$ROOT"/specs/${n}-*.md)
  grep -q '^\*\*Status:\*\* Done' "$f" || { echo "=== GATE FAILED: spec status ==="; echo "$f is not marked **Status:** Done"; ok=1; }
  grep -q '^## Log' "$f" || { echo "=== GATE FAILED: spec log ==="; echo "$f has no ## Log section"; ok=1; }
  return $ok
}

round4_rules() { # extra rules for the round-4 redesign specs 64-75
  local n; n=$(basename "$1" | cut -c1-2)
  if [ "$n" -ge 64 ] && [ "$n" -le 75 ]; then cat <<'R4'
Round-4 redesign rules (these override the Owns-only rule for client/e2e/ only):
- Existing browser tests in client/e2e/ (specs, fixtures/screens.ts, fixtures/workspace.ts) were written for the old UI.
  When one fails only because the screen this spec rebuilds now shows the approved design/v3 copy or layout, update
  that assertion or fixture so it checks the same user behaviour against the new screen. Never delete a check to
  make it pass, and never weaken what it proves. Record each changed assertion in the Log.
- When a browser check fails because it depends on behaviour a LATER round-4 spec owns (for example the Class Results
  "Not taken" filter belongs to spec 70), mark only that test with test.fixme and a comment "re-enable in spec NN",
  note it in the Log, and continue. Do not block on it.
- If this spec's number appears in any "re-enable in spec NN" comment, implement the behaviour and remove the fixme.
- Screenshot baselines are refreshed automatically by the runner; do not hand-edit snapshot PNGs.
R4
  fi
}

prompt_for() { # $1 spec file
  cat <<EOF
You are implementing exactly ONE spec in this repository: $1

Follow specs/AGENT-GUIDE.md. Read, in order: specs/AGENT-GUIDE.md, specs/ARCHITECTURE.md, specs/DESIGN-SYSTEM.md (UI specs),
specs/INVENTORY.md and specs/inventory/*.md, docs/planning/pipeline-design.md, then the spec itself and every file in its
**Reuses:** line. Read the Logs of the specs it depends on.

Rules:
- Implement only this spec. Create/edit only the files in its **Owns:** line, plus files its Scope explicitly allows.
- Reuse existing code named in Reuses/INVENTORY; do not duplicate. Check installed package types before using an API.
- No git commits, branches, stash, reset, checkout or clean. No GitHub issues or PRs (there is no remote).
- Never modify the legacy CV flow files or anything under design/.
- Write every unit test named in "Done when" and run it, then the whole unit suite, typecheck, lint (client) and build
  for each package you touched. Fix failures you caused. Existing tests must keep passing (unless this spec deletes them).
- Done-when items tagged [requires: ...] (real database, real provider keys, recorded audio): do NOT run them. Leave
  them unchecked and record "Deferred: needs <thing>" in the Log.
- When every other Done-when item truly holds: tick those boxes, set "**Status:** Done", and append a "## Log" section
  at the very end (it must stay the last section) with a dated entry (use the real date from \`date +%F\`): what you
  built, real test counts, every deviation from the spec and why, deferred items.
- Update this spec's row in specs/PROGRESS.md (Status and a one-line Note) and append one dated line to its Log.
- Write specs/inventory/<this spec's file name> listing what you created, in the entry shape from INVENTORY.md.
- If the spec contradicts the code or itself, make the smallest sensible decision consistent with ARCHITECTURE.md,
  record it in the Log, and continue. Do not stop to ask questions; nobody is available.
- Finish with a final line exactly "RESULT: DONE" or "RESULT: BLOCKED <reason>".
$(round4_rules "$1")
EOF
}

for f in "$ROOT"/specs/[0-9][0-9]-*.md; do
  n=$(basename "$f" | cut -c1-2)
  [[ "$n" < "$START" || "$n" > "$END" ]] && continue
  if grep -q '^\*\*Status:\*\* Done' "$f"; then log "spec $n already Done, skipping"; continue; fi
  tier=$(grep -m1 '^\*\*Model:\*\*' "$f" | awk '{print $2}')
  effort=medium; [ "$tier" = "Heavy" ] && effort=high
  tree=$(snapshot); log "spec $n start (tier $tier, effort $effort, pre-snapshot tree $tree)"
  attempt=0; extra=""
  while :; do
    attempt=$((attempt+1))
    p="$(prompt_for "specs/$(basename "$f")")$extra"
    timeout 7200 codex exec -m gpt-6.2-sol -c model_reasoning_effort="\"$effort\"" -s workspace-write -C "$ROOT" \
      -o "$LOGDIR/spec-$n-attempt-$attempt.last.txt" "$p" > "$LOGDIR/spec-$n-attempt-$attempt.log" 2>&1
    log "spec $n codex attempt $attempt exit $? : $(tail -1 "$LOGDIR/spec-$n-attempt-$attempt.last.txt" 2>/dev/null)"
    failures=$(gates "$n"); grc=$?
    if [ $grc -eq 0 ]; then log "spec $n PASSED gates (attempt $attempt)"; break; fi
    echo "$failures" > "$LOGDIR/spec-$n-gates-$attempt.txt"
    log "spec $n gates failed (attempt $attempt): $(echo "$failures" | grep '=== GATE FAILED' | tr '\n' ' ')"
    if [ $attempt -ge 3 ]; then log "spec $n STOPPED after 3 attempts; restore point tree $tree"; exit 1; fi
    extra=$'\n\nThis is a retry. You (or a previous run) already worked on this spec; continue from the current files.\nThe independent verification gates failed with:\n'"$failures"$'\nFix the cause (do not weaken or delete tests to pass), then complete the spec as described above.'
  done
done
log "all specs in range $START-$END passed"
