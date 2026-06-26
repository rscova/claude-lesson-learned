# Lean Lessons + Auto-Consolidation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make stored lessons terse (one grouped bullet each) and add size-detection that triggers a subagent to consolidate the global lessons file, cutting the per-session injection cost.

**Architecture:** Deterministic Node hooks detect size and remind; the model (via skill/command) dispatches a `general-purpose` subagent that rewrites the lessons file in place and returns a one-line receipt. Day-to-day writes just append one terse bullet; grouping/merging/pruning is deferred to consolidation.

**Tech Stack:** Pure Node (no deps), Markdown skill/command files, plugin.json. Tests are zero-dependency Node scripts using `node:assert`, run with `node test/<file>.js`.

## Global Constraints

- Hooks stay **pure Node**, cross-platform (Windows/macOS/Linux), no shell, no extra runtime.
- A hook must **never throw/block** on IO or parse errors — wrap in try/catch, fail silent.
- The lessons store lives **outside** the plugin: `$CLAUDE_CONFIG_DIR/lessons/lessons.md` (default `~/.claude/lessons/lessons.md`).
- Only the text **after** the `<!-- lessons-start -->` marker is ever rewritten; header + marker are preserved.
- Stored lesson format: **one bullet** `- **<trigger>:** <rule with why folded in>`, grouped under `##` headers. No per-lesson date, no `###` title.
- Threshold env vars: `LESSONS_MAX_CHARS` (default `6000`), `LESSONS_MAX_ENTRIES` (default `30`).
- New code comments/strings: match existing bilingual style (hook reminders in Spanish, code comments in English).

---

### Task 1: lib.js — threshold helpers + SEED update

**Files:**
- Modify: `hooks/lib.js`
- Test: `test/lib.test.js` (create)

**Interfaces:**
- Produces (added to `module.exports`):
  - `bodyAfter(content: string) -> string` — trimmed text after `MARKER`; `''` if no marker.
  - `countEntries(body: string) -> number` — count of lines matching `^[ \t]*- `.
  - `maxChars() -> number`, `maxEntries() -> number` — env-backed thresholds with defaults.
  - `thresholdStatus(body: string) -> { chars: number, entries: number, over: boolean }`.

- [ ] **Step 1: Write the failing test** — create `test/lib.test.js`:

```js
var assert = require('assert');
var lib = require('../hooks/lib');

// bodyAfter: returns trimmed text after the marker
var doc = lib.SEED + '## Group A\n- **x:** rule one.\n- **y:** rule two.\n';
var body = lib.bodyAfter(doc);
assert.strictEqual(body.indexOf('## Group A'), 0, 'body starts right after marker');
assert.strictEqual(lib.bodyAfter('no marker here'), '', 'no marker -> empty');

// countEntries: counts bullet lines only (not ## headers)
assert.strictEqual(lib.countEntries(body), 2, 'two bullets counted');
assert.strictEqual(lib.countEntries('## H\nplain text\n'), 0, 'no bullets -> 0');

// thresholdStatus honours env, recomputed per call
process.env.LESSONS_MAX_ENTRIES = '1';
process.env.LESSONS_MAX_CHARS = '999999';
var a = lib.thresholdStatus(body);
assert.strictEqual(a.entries, 2);
assert.ok(a.over, 'over by entry count');

process.env.LESSONS_MAX_ENTRIES = '999';
process.env.LESSONS_MAX_CHARS = '5';
assert.ok(lib.thresholdStatus(body).over, 'over by char count');

process.env.LESSONS_MAX_ENTRIES = '999';
process.env.LESSONS_MAX_CHARS = '999999';
assert.ok(!lib.thresholdStatus(body).over, 'under both thresholds');

console.log('lib.test OK');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node test/lib.test.js`
Expected: FAIL — `TypeError: lib.bodyAfter is not a function`.

- [ ] **Step 3: Add the helpers to `hooks/lib.js`**

Insert this block immediately **before** the `module.exports = {` line:

```js
// Env-backed integer with a positive-default fallback.
function envInt(name, dflt) {
  var v = parseInt(process.env[name], 10);
  return (isFinite(v) && v > 0) ? v : dflt;
}
function maxChars() { return envInt('LESSONS_MAX_CHARS', 6000); }
function maxEntries() { return envInt('LESSONS_MAX_ENTRIES', 30); }

// Trimmed text after the marker. '' if marker missing or nothing follows.
function bodyAfter(content) {
  var s = String(content || '');
  var idx = s.indexOf(MARKER);
  if (idx < 0) return '';
  return s.slice(idx + MARKER.length).trim();
}

// Count lesson bullets: lines starting with '- ' (optionally indented).
function countEntries(body) {
  var m = String(body || '').match(/^[ \t]*- /gm);
  return m ? m.length : 0;
}

// Size/entry status for the injection body vs the configured thresholds.
function thresholdStatus(body) {
  var chars = String(body || '').length;
  var entries = countEntries(body);
  return { chars: chars, entries: entries, over: chars > maxChars() || entries > maxEntries() };
}
```

Then add these keys to the `module.exports` object (alongside the existing ones):

```js
  maxChars: maxChars,
  maxEntries: maxEntries,
  bodyAfter: bodyAfter,
  countEntries: countEntries,
  thresholdStatus: thresholdStatus,
```

- [ ] **Step 4: Update the `SEED` array in `hooks/lib.js`**

Replace these two lines:

```js
	'Do not edit by hand except to prune/merge entries. Keep the list short and sharp',
	'(a bloated list stops being read).',
```

with:

```js
	'Format: one terse bullet per lesson under `##` theme groups —',
	'`- **trigger:** rule with the why folded in`. No dates, no titles.',
	'Consolidation (group/merge/compress/prune) runs via `/lesson-compact` or an',
	'auto-reminder when the file grows. A bloated list stops being read.',
```

- [ ] **Step 5: Run test to verify it passes**

Run: `node test/lib.test.js`
Expected: PASS — prints `lib.test OK`.

- [ ] **Step 6: Commit**

```bash
git add hooks/lib.js test/lib.test.js
git commit -m "feat(lib): threshold helpers + grouped-format seed"
```

---

### Task 2: lesson-recall.js — append consolidation reminder when over threshold

**Files:**
- Modify: `hooks/lesson-recall.js`
- Test: `test/recall.test.js` (create)

**Interfaces:**
- Consumes: `lib.bodyAfter`, `lib.thresholdStatus` (Task 1), `lib.ensureLessonsFile`, `lib.lessonsFile`, `lib.MARKER`.
- Produces: stdout = the existing injection, plus a `[!] LECCIONES: archivo grande …` line appended **only** when `thresholdStatus(body).over` is true.

- [ ] **Step 1: Write the failing test** — create `test/recall.test.js`:

```js
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');

function run(env) {
  return cp.execFileSync('node', [path.join(__dirname, '..', 'hooks', 'lesson-recall.js')], {
    env: Object.assign({}, process.env, env),
    encoding: 'utf8',
    input: ''
  });
}

var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-'));
fs.mkdirSync(path.join(tmp, 'lessons'), { recursive: true });
var file = path.join(tmp, 'lessons', 'lessons.md');

var MARKER = '<!-- lessons-start -->';
var body = '';
for (var i = 0; i < 5; i++) { body += '- **t' + i + ':** some rule text here.\n'; }
fs.writeFileSync(file, '# header\n' + MARKER + '\n' + body, 'utf8');

// Over by entry count -> reminder present
var out1 = run({ CLAUDE_CONFIG_DIR: tmp, LESSONS_MAX_ENTRIES: '2', LESSONS_MAX_CHARS: '999999' });
assert.ok(out1.indexOf('LECCIONES GLOBALES') >= 0, 'injects lessons body');
assert.ok(out1.indexOf('[!] LECCIONES: archivo grande') >= 0, 'reminder present when over');

// Under both thresholds -> no reminder
var out2 = run({ CLAUDE_CONFIG_DIR: tmp, LESSONS_MAX_ENTRIES: '999', LESSONS_MAX_CHARS: '999999' });
assert.ok(out2.indexOf('LECCIONES GLOBALES') >= 0, 'still injects body');
assert.ok(out2.indexOf('archivo grande') < 0, 'no reminder when under');

console.log('recall.test OK');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node test/recall.test.js`
Expected: FAIL — the assertion `reminder present when over` throws (current hook never emits it).

- [ ] **Step 3: Replace the body of `hooks/lesson-recall.js`**

Keep the shebang + leading comment block. Replace everything from `var fs = require('fs');` to the end with:

```js
var fs = require('fs');
var lib = require('./lib');

lib.ensureLessonsFile();

var content = '';
try { content = fs.readFileSync(lib.lessonsFile(), 'utf8'); } catch (e) { content = ''; }

var body = lib.bodyAfter(content);
if (body) {
  var out = 'LECCIONES GLOBALES APRENDIDAS (no repitas estos errores en ningun proyecto):\n\n' + body;
  var st = lib.thresholdStatus(body);
  if (st.over) {
    var tokens = Math.round(st.chars / 4);
    out += '\n\n[!] LECCIONES: archivo grande (' + st.entries + ' entradas, ~' + tokens +
      ' tokens). Esta sesion, si tienes margen, invoca lesson-learned en modo consolidar ' +
      '(despacha un subagente): agrupa por tema, fusiona duplicados, reescribe terse, poda obsoletas.';
  }
  process.stdout.write(out);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node test/recall.test.js`
Expected: PASS — prints `recall.test OK`.

- [ ] **Step 5: Commit**

```bash
git add hooks/lesson-recall.js test/recall.test.js
git commit -m "feat(recall): consolidation reminder when lessons file grows"
```

---

### Task 3: SKILL.md — terse format + consolidation procedure

**Files:**
- Modify: `skills/lesson-learned/SKILL.md`

**Interfaces:**
- Produces: the canonical terse format spec and the subagent consolidation procedure that `/lesson-compact` and the auto-reminder both rely on.

- [ ] **Step 1: Update the Core principle line**

Replace:

```markdown
**Core principle:** A lesson only counts if (a) it names a *root cause*, not just a symptom, and (b) it states a *rule* concrete enough to change future behavior.
```

with:

```markdown
**Core principle:** A lesson only counts if (a) you found the *root cause*, not just a symptom, and (b) you store a *rule* concrete enough to change future behavior. Find the cause while analyzing; **store** only the terse rule with the "why" folded in — the stored block is re-injected every session, so every word is recurring token cost.
```

- [ ] **Step 2: Replace the "Lesson Format" section**

Replace the whole `## Lesson Format (global lessons.md)` section (the heading, prose, and the ```markdown code block```) with:

```markdown
## Lesson Format (global `lessons.md`)

Store the tersest form that still prevents the repeat: **one bullet** per lesson — the trigger/scope in bold, then the rule with the cause/why folded in as a short parenthetical. No date, no title header. Append after the `<!-- lessons-start -->` marker:

​```markdown
- **<trigger/scope>:** <rule, with the why folded in (cause → consequence)>.
​```

Example:

​```markdown
- **Workflow scripts:** never put a backtick in a template-literal prompt (closes it early → parse fail). Build strings as single-quoted lines joined with '\n'.
​```

You still **find the root cause** while analyzing — that is how you derive a good rule — you just do not store it as a separate field. Routine writes only **append** the bullet (after a dedup check); grouping under `##` theme headers is handled by consolidation, so a normal write never has to find or create a section. If an obvious matching `##` group already exists, append under it; otherwise append at the end.
```

(Note: the `​` zero-width marks above are only to show nested fences in this plan — in `SKILL.md` write plain triple-backtick fences.)

- [ ] **Step 3: Replace the "Dedup & Pruning" section**

Replace the whole `## Dedup & Pruning` section with:

```markdown
## Dedup & Pruning

- Before writing, scan the target file for a lesson with the same root cause. Merge into it (sharpen the rule, add the new trigger) instead of appending a near-copy.
- Size is managed by **consolidation**, not by hand. The `lesson-recall` hook compares the injected body against `LESSONS_MAX_CHARS` (default 6000) and `LESSONS_MAX_ENTRIES` (default 30); over either, it appends a reminder to consolidate. The user can also run `/lesson-compact` any time.

## Consolidation (runs in a subagent)

**Triggered when:** the `lesson-recall` reminder appears, OR the user runs `/lesson-compact`.
**Why a subagent:** the file can be large; the read + full rewrite should not burn main-context tokens.

Dispatch **one** `general-purpose` subagent. Pass it the lessons path (`$CLAUDE_CONFIG_DIR/lessons/lessons.md`, default `~/.claude/lessons/lessons.md`) and these instructions verbatim:

1. Read the file. Operate ONLY on the text after the `<!-- lessons-start -->` marker; leave the header and the marker untouched.
2. Back up first: copy the file to `lessons.md.bak` (overwrite any prior backup).
3. Group every lesson under `##` theme headers (e.g. "Workflow / orchestration", "Process / planning", "Concurrency", "Tooling").
4. Merge duplicates/overlaps: lessons with the same root cause become ONE sharpened bullet.
5. Rewrite any verbose or old-format entry into the terse one-bullet form (`- **trigger:** rule with why inline`; no date, no `###` header).
6. Prune stale, one-off, or low-value entries.
7. Write the result back in place (header + marker + regrouped body).
8. Return ONLY a one-line receipt: `consolidated: <oldEntries>→<newEntries> entries, <oldChars>→<newChars> chars`.

Do NOT let the subagent invent new lessons or change a rule's meaning — only reorganize, merge, compress, and prune. Show the receipt to the user.
```

- [ ] **Step 4: Verify the edits landed**

Run: `node -e "var s=require('fs').readFileSync('skills/lesson-learned/SKILL.md','utf8'); if(!/Consolidation \(runs in a subagent\)/.test(s)||!/\*\*one bullet\*\* per lesson/.test(s)||/\*\*Root cause:\*\*/.test(s)) { console.error('SKILL.md check FAILED'); process.exit(1);} console.log('SKILL.md OK');"`
Expected: prints `SKILL.md OK` (consolidation section present, terse format present, old `**Root cause:**` field gone).

- [ ] **Step 5: Commit**

```bash
git add skills/lesson-learned/SKILL.md
git commit -m "docs(skill): terse lesson format + subagent consolidation procedure"
```

---

### Task 4: /lesson-compact command

**Files:**
- Create: `commands/lesson-compact.md`

**Interfaces:**
- Consumes: the consolidation procedure in `SKILL.md` (Task 3).

- [ ] **Step 1: Create `commands/lesson-compact.md`**

```markdown
---
description: Consolidate the global lessons file (group, merge, compress, prune) via a subagent
---

Invoke the `lesson-learned` skill in **consolidate mode**.

Dispatch a single `general-purpose` subagent to reorganize the global lessons file
(`$CLAUDE_CONFIG_DIR/lessons/lessons.md`, default `~/.claude/lessons/lessons.md`):

- Back up to `lessons.md.bak` first.
- Operate only on the text after the `<!-- lessons-start -->` marker.
- Group lessons under `##` theme headers, merge duplicates, rewrite each into the terse
  one-bullet form (`- **trigger:** rule with why inline`; no dates, no titles), prune
  stale/low-value entries, write the result back.
- Return only a one-line receipt; show it to the user.

Do not invent or reinterpret lessons — only reorganize, merge, compress, and prune.
```

- [ ] **Step 2: Verify it parses as a command (front-matter present)**

Run: `node -e "var s=require('fs').readFileSync('commands/lesson-compact.md','utf8'); if(!/^---[\s\S]*description:[\s\S]*---/.test(s)){console.error('cmd FAIL');process.exit(1);} console.log('cmd OK');"`
Expected: prints `cmd OK`.

- [ ] **Step 3: Commit**

```bash
git add commands/lesson-compact.md
git commit -m "feat(command): add /lesson-compact"
```

---

### Task 5: plugin.json — version bump

**Files:**
- Modify: `.claude-plugin/plugin.json`
- Test: `test/plugin.test.js` (create)

**Interfaces:**
- Produces: `plugin.json` `version` = `1.0.3`.

- [ ] **Step 1: Write the failing test** — create `test/plugin.test.js`:

```js
var assert = require('assert');
var pj = require('../.claude-plugin/plugin.json');
assert.strictEqual(pj.version, '1.0.3', 'plugin version bumped to 1.0.3');
console.log('plugin.test OK');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node test/plugin.test.js`
Expected: FAIL — `version bumped to 1.0.3` ('1.0.0' !== '1.0.3').

- [ ] **Step 3: Edit `.claude-plugin/plugin.json`**

Change line 3 from:

```json
  "version": "1.0.0",
```

to:

```json
  "version": "1.0.3",
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node test/plugin.test.js`
Expected: PASS — prints `plugin.test OK`.

- [ ] **Step 5: Commit**

```bash
git add .claude-plugin/plugin.json test/plugin.test.js
git commit -m "chore: bump plugin version to 1.0.3"
```

---

### Task 6: README — document terse format, consolidation, env vars

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Add `/lesson-compact` to the Usage section**

In the `## Usage` section, after the `- **Manual:** run /lesson …` bullet, add:

```markdown
- **Consolidate:** run `/lesson-compact` to compress and regroup the lessons file (also
  auto-suggested when it grows). A subagent does the rewrite; you get a one-line receipt.
```

- [ ] **Step 2: Replace the format guidance in "Where lessons live"**

Replace:

```markdown
Everything after the `<!-- lessons-start -->` marker in `lessons.md` is what gets
injected each session. Edit by hand only to prune or merge — keep it short and sharp.
```

with:

```markdown
Everything after the `<!-- lessons-start -->` marker in `lessons.md` is what gets injected
each session. Lessons are stored terse — one bullet each (`- **trigger:** rule with the
why inline`), grouped under `##` theme headers, no dates. Prefer `/lesson-compact` over
hand-editing.

### Keeping it lean

The injected block is a recurring per-session token cost, so the plugin keeps it small:

- **Terse writes** — each lesson is a single bullet with the cause folded into the rule.
- **Auto-detected growth** — the `lesson-recall` hook compares the injected body against
  `LESSONS_MAX_CHARS` (default `6000`) and `LESSONS_MAX_ENTRIES` (default `30`); over
  either, it appends a reminder to consolidate. Override via env vars.
- **Subagent consolidation** — `/lesson-compact` (or the reminder) dispatches a
  `general-purpose` subagent that backs up to `lessons.md.bak`, groups by theme, merges
  duplicates, rewrites verbose entries terse, prunes stale ones, and returns a one-line
  receipt — keeping the heavy rewrite out of your main context.
```

- [ ] **Step 3: Verify the edits landed**

Run: `node -e "var s=require('fs').readFileSync('README.md','utf8'); if(!/lesson-compact/.test(s)||!/LESSONS_MAX_CHARS/.test(s)){console.error('README FAIL');process.exit(1);} console.log('README OK');"`
Expected: prints `README OK`.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs(readme): terse format, consolidation, env thresholds"
```

---

### Task 7: Full verification + rollout (manual)

**Files:** none (operational).

**Interfaces:**
- Consumes: all prior tasks.

- [ ] **Step 1: Run the full test suite**

Run: `node test/lib.test.js && node test/recall.test.js && node test/plugin.test.js`
Expected: three OK lines, exit 0.

- [ ] **Step 2: Smoke-test the recall hook against a real over-threshold file** (uses a temp dir, does NOT touch your real lessons)

Run (bash):
```bash
TMP="$(mktemp -d)"; mkdir -p "$TMP/lessons"; printf '# h\n<!-- lessons-start -->\n- **a:** r1.\n- **b:** r2.\n- **c:** r3.\n' > "$TMP/lessons/lessons.md"; CLAUDE_CONFIG_DIR="$TMP" LESSONS_MAX_ENTRIES=2 node hooks/lesson-recall.js; echo
```
Expected: the lessons body followed by a `[!] LECCIONES: archivo grande (3 entradas, …)` line.

- [ ] **Step 3: Reinstall/refresh the installed plugin so the new hooks are active**

The repo is the *source*; the active copy lives under `~/.claude/plugins/cache/…`. Update it (e.g. `/plugin uninstall lesson-learned@lesson-learned` then `/plugin install lesson-learned@lesson-learned`, or reinstall from the local marketplace), then **start a new session**. Confirm sessions still load lessons with no errors.

- [ ] **Step 4: Migrate the live lessons file (requires user confirmation)**

⚠️ This rewrites the user's real `~/.claude/lessons/lessons.md`. Confirm with the user first. The subagent backs up to `lessons.md.bak` before writing.

Run `/lesson-compact` (or dispatch the consolidation subagent per the SKILL.md procedure). Verify: receipt shows a smaller entry/char count, `lessons.md.bak` exists, and the new body is grouped terse bullets. If wrong, restore: `cp ~/.claude/lessons/lessons.md.bak ~/.claude/lessons/lessons.md`.

- [ ] **Step 5: Final branch state**

Confirm all tasks committed: `git log --oneline feat/lean-lessons-v1.0.3`. Do NOT push (user pushes manually).

---

## Self-Review

**Spec coverage:**
- A. Terse/grouped/no-date format → Tasks 3 (spec), 1 (seed), 6 (readme). ✓
- B. Write flow appends terse bullet → Task 3. ✓
- C. Subagent consolidation (group/merge/terse/prune/backup/receipt) → Tasks 3, 4. ✓
- D. recall detection + reminder + env thresholds → Tasks 1, 2. ✓
- E. /lesson-compact manual trigger → Task 4. ✓
- F. Migration → Task 7 step 4. ✓
- Files list (SKILL, recall, lib, command, plugin.json, README) all covered; version bump Task 5. ✓

**Placeholder scan:** No TBD/TODO; every code/edit step shows exact content and exact commands with expected output. ✓

**Type consistency:** `bodyAfter` / `countEntries` / `thresholdStatus` / `maxChars` / `maxEntries` defined in Task 1 and consumed with identical names/shapes in Task 2 and tests. `thresholdStatus(body)` returns `{chars, entries, over}` — used as `st.over`, `st.entries`, `st.chars`. ✓
