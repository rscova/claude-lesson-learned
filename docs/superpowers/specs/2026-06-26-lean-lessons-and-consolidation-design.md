# lesson-learned v1.0.3 — Lean lessons + auto-consolidation

**Date:** 2026-06-26
**Status:** Approved design, ready for implementation plan

## Problem

The `lesson-recall` SessionStart hook injects the entire post-marker body of
`~/.claude/lessons/lessons.md` into **every** session, in **every** project. That body
is therefore pure input-token cost paid forever. Two issues compound it:

1. **Verbose per-lesson format.** Each lesson is a 4-field block
   (Error / Root cause / Rule / Context) plus a `### date — title` header — ~80–90 words.
2. **No size control.** Pruning is only a manual suggestion in `SKILL.md`
   ("if >40 entries… prune"). Nothing detects growth; nothing triggers consolidation.

The file grows unbounded and silently inflates every session's prompt.

## Goal

- Lessons stored in the tersest form that still prevents the repeat (~75% smaller).
- When the file grows past a threshold, the system **detects** it and a **subagent**
  consolidates (group → merge → rewrite terse → prune), keeping the heavy read/rewrite
  out of main context.
- Day-to-day lesson writes stay dead-simple (append one bullet).

## Design

### A. Stored format — terse, grouped, no dates

Each lesson is a single bullet: trigger/scope in bold, the rule with the "why" folded
inline. Lessons sit under `##` theme group headers. No per-lesson date, no `###` title.

```markdown
## Workflow / orchestration
- **Workflow scripts:** never put a backtick in a template-literal prompt (closes it early
  → parse fail). Build strings as single-quoted lines joined with '\n'.
- **After a review workflow:** reconcile returned results vs dimensions dispatched — agents
  can error (null) or return a stub; re-run/cover any dropped dimension before declaring done.

## Process / planning
- **Non-trivial feature build w/ superpowers:** no file edits until a written plan exists or
  the user says "just code it". Answering design questions ≠ a green light.
```

Rationale: what the model needs re-injected each session is the **rule** + **when it
applies**. The root cause matters at *write* time (to derive a good rule); re-reading it
every session is redundant token cost, so it is folded into the rule as a short parenthetical.

### B. Write flow (frequent, cheap) — unchanged trigger, leaner output

The skill still **analyzes** the root cause in its reasoning (quality unchanged), but
**stores** only the terse bullet with the "why" folded in. The write step **appends** the
bullet (after a dedup check). Grouping is *deferred to consolidation* so a routine write
never has to find/create the right section — it just appends. This keeps the common path
robust.

If an obvious matching group header already exists, the model may append under it; otherwise
appending at the end is fine — consolidation will regroup.

### C. Consolidation flow (the "agrupar / resumir") — runs in a subagent

Triggered by the recall-hook reminder (D) or the manual command (E). The main model
**dispatches one `general-purpose` subagent**, composing the prompt from the procedure in
`SKILL.md` and passing the well-known lessons path
(`$CLAUDE_CONFIG_DIR/lessons/lessons.md`, default `~/.claude/lessons/lessons.md`).

The subagent:
1. Reads the lessons file (everything after `<!-- lessons-start -->`).
2. **Groups** bullets under `##` theme headers.
3. **Merges** duplicates / overlaps (same root cause → one sharpened bullet).
4. **Rewrites** any still-verbose entry into the terse bullet form (A).
5. **Prunes** stale / one-off / low-value entries.
6. Writes the result back in place (preserving the header and the `<!-- lessons-start -->`
   marker — only the body after the marker is rewritten).
7. Returns a **one-line receipt only**, e.g. `consolidated: 28→13 entries, 9.1k→3.6k chars`.

Main context sees only the receipt; the large read/rewrite stays in the subagent.

The procedure lives **once** in `SKILL.md`; the main model composes the subagent dispatch
from it. No separate reference file, no plugin-path resolution wrinkle.

### D. Detection — `lesson-recall` hook

After building the injection body, the hook measures it:
- `chars` = length of the post-marker body.
- `entries` = count of lesson bullet lines (lines matching `^- ` / `^  - `).

If `chars > LESSONS_MAX_CHARS` **or** `entries > LESSONS_MAX_ENTRIES`, append a short
reminder to the injected output:

> `[!] LECCIONES: archivo grande (N entradas, ~M tokens). Esta sesión, si tienes margen,
> invoca lesson-learned en modo consolidar (despacha un subagente): agrupa por tema, fusiona
> duplicados, reescribe terse, poda obsoletas.`

Self-extinguishing: after consolidation the file drops below threshold and the reminder
stops. No state/flag needed. The reminder is phrased as "if you have slack" so it never
forces consolidation mid-task.

Thresholds via env, with defaults:
- `LESSONS_MAX_CHARS` — default `6000` (≈ 1.5k tokens).
- `LESSONS_MAX_ENTRIES` — default `30`.

### E. Manual trigger — `/lesson-compact`

New command `commands/lesson-compact.md`. Invokes the `lesson-learned` skill in consolidate
mode → dispatches the subagent (C). For on-demand compaction regardless of threshold.

### F. Migration

After implementation, run consolidation **once** (via `/lesson-compact` or the subagent
directly) to convert the existing verbose, dated entries in the live `lessons.md` into the
terse grouped form. Immediate token cut and an end-to-end proof.

## Files touched

| File | Change |
|---|---|
| `skills/lesson-learned/SKILL.md` | New terse format spec (no dates/headers, grouped bullets); update core principle (analyze cause → store terse); add "Consolidation (subagent)" section with the procedure + dispatch instructions. |
| `hooks/lesson-recall.js` | Add size/entry measurement + threshold reminder appended to injection. |
| `hooks/lib.js` | Add threshold env reads (defaults), a body-size + entry-count helper; tweak `SEED` header (grouped-structure hint; drop the stale "40 entries" wording). |
| `commands/lesson-compact.md` | **New** — manual consolidation command. |
| `.claude-plugin/plugin.json` | Version `1.0.2` → `1.0.3`. |
| `README.md` | Document terse format, consolidation (subagent), env thresholds, `/lesson-compact`. |

## Out of scope (YAGNI)

- No new hooks beyond editing `lesson-recall`.
- No hysteresis/flag files for the reminder (self-extinguishing is enough).
- No per-lesson dates or staleness timestamps.

## Success criteria

- A newly written lesson is a single grouped bullet, no date/header.
- With a file over threshold, a fresh session's injection ends with the consolidation reminder.
- `/lesson-compact` (and the auto path) dispatch a subagent that rewrites the file and the
  main thread receives only a one-line receipt.
- After migration, the live `lessons.md` body is materially smaller and grouped by theme.
- All hooks remain pure Node, cross-platform, and never block on IO errors.
