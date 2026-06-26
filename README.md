# lesson-learned — a self-improving Claude Code plugin

Make Claude learn from its mistakes **once**, and never repeat them.

Every time Claude makes an error you correct, it stores a terse **corrective rule**
(root cause folded in) into a persistent lessons file. Those lessons are injected back
into context at the start of every session — so Claude gets sharper and more precise
over time, across every project.

Cross-platform: **Windows, macOS, Linux** (hooks are pure Node, which Claude Code
already ships with — no extra runtime to install).

---

## How it works

Three hooks + one skill + one persistent store:

| Piece | Type | Role |
| --- | --- | --- |
| `lesson-detect` | `UserPromptSubmit` hook | Scans your message for correction phrases; flags the turn and reminds Claude to record a lesson. **Never writes on its own.** |
| `lesson-reflect` | `Stop` hook | If the turn had a correction, asks Claude for a final honest self-reflection before ending (loop-guarded). |
| `lesson-recall` | `SessionStart` hook | Injects all stored lessons into every new session. Auto-creates the store on first run. |
| `lesson-learned` | Skill | The brain: Claude invokes it to judge whether a real mistake happened, find the root cause, and write the rule. |
| `lessons.md` | File in `~/.claude/lessons/` | The persistent store. Lives **outside** the plugin, so it survives updates/uninstall. |

```text
you correct Claude → detect flags + reminds → Claude invokes lesson-learned
   → judges if real error → writes root cause + rule → next session: recall injects it
   → Claude doesn't repeat it
```

**Why a hook + a skill (not just a skill)?** Skills don't auto-fire — only hooks run
on events. The hooks detect and remind; the skill (driven by Claude's judgment) decides
and writes. This keeps the lessons log signal-rich instead of full of false positives.

---

## Install

```text
/plugin marketplace add rscova/claude-lesson-learned
/plugin install lesson-learned@lesson-learned
```

Restart Claude Code (or start a new session) so the hooks activate. Done — the lessons
store is created automatically the first time it runs.

## Usage

- **Automatic:** when you correct Claude ("no, that's wrong", "eso está mal",
  "same mistake again"), the system fires on its own.
- **Manual:** run `/lesson` (optionally `/lesson <what to record>`) to force a capture.
- **Consolidate:** run `/lesson-compact` to compress and regroup the lessons file (also
  auto-suggested when it grows). A subagent does the rewrite; you get a one-line receipt.

## Where lessons live

- **Global** behavior lessons (apply everywhere): `~/.claude/lessons/lessons.md`
  (or `$CLAUDE_CONFIG_DIR/lessons/lessons.md`).
- **Project-specific** lessons: written to that project's memory/`MEMORY.md` if it uses one.

Everything after the `<!-- lessons-start -->` marker in `lessons.md` is what gets injected
each session. Lessons are stored terse — one bullet each (`- **trigger:** rule with the
why inline`), in caveman-ultra style (articles/filler dropped; identifiers and error
strings kept exact), grouped under `##` theme headers, no dates. This is baked into the
skill, so every install gets it by default — no caveman plugin required, no hand-editing.
Prefer `/lesson-compact` over hand-editing.

### Keeping it lean

The injected block is a recurring per-session token cost, so the plugin keeps it small:

- **Terse writes** — each lesson is a single bullet with the cause folded into the rule,
  written caveman-ultra (drop articles/filler; keep identifiers and error strings exact).
- **Auto-detected growth** — the `lesson-recall` hook compares the injected body against
  `LESSONS_MAX_CHARS` (default `6000`) and `LESSONS_MAX_ENTRIES` (default `30`); over
  either, it appends a reminder to consolidate. Override via env vars.
- **Subagent consolidation** — `/lesson-compact` (or the reminder) dispatches a
  `general-purpose` subagent that backs up to `lessons.md.bak`, groups by theme, merges
  duplicates, rewrites verbose entries terse, prunes stale ones, and returns a one-line
  receipt — keeping the heavy rewrite out of your main context.

## Tuning detection

The correction phrases live in [`hooks/lesson-detect.js`](hooks/lesson-detect.js) as a
regex (`PATTERN`). Add or remove phrases to fit how you talk and which false positives
annoy you. The hook only *reminds* — it never writes a lesson — so a false positive
costs nothing: Claude judges and records nothing.

## Uninstall

```text
/plugin uninstall lesson-learned@lesson-learned
```

Your accumulated `~/.claude/lessons/lessons.md` is **not** deleted (it lives outside the
plugin). Remove it manually if you want a clean slate.

## License

MIT — see [LICENSE](LICENSE).
