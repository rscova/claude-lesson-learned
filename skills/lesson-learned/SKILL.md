---
name: lesson-learned
description: Use when you made a mistake the user corrected, when a tool or test failure exposed a flaw in your reasoning, when a hook reminder flags a likely error, or when the user runs /lesson — any moment you should capture a mistake so you never repeat it.
---

# Lesson Learned

## Overview

Turn a mistake into a durable rule. Each time you err, find the `root cause`, then store a terse `corrective rule` (the why folded in) into persistent memory so future sessions load it and you don't repeat it. Goal: get sharper and more precise over time.

**Core principle:** A lesson only counts if (a) you found the *root cause*, not just a symptom, and (b) you store a *rule* concrete enough to change future behavior. Find the cause while analyzing; **store** only the terse rule with the "why" folded in — the stored block is re-injected every session, so every word is recurring token cost.

## When to Use

- User corrects you ("no", "that's wrong", "you messed up", "same mistake again", "eso no era").
- A hook injected a reminder that the user may be correcting you.
- A tool/test failure revealed your assumption was wrong.
- The user runs `/lesson` (manual capture).
- You catch your own mistake mid-task.

**When NOT to use:** expected iteration failures (a test red on purpose), the user changing their mind (new requirement ≠ your error), or trivial typos with no reusable lesson. Quality over quantity — a noisy log is a useless log.

## Process

1. **Judge first.** Was this genuinely *your* error, or a requirement change / expected failure? If not your error → stop, record nothing.
2. **Find the root cause.** Not "I wrote the wrong path" but "I assumed the path without verifying it exists." The cause is what generalizes.
3. **Write the rule.** A concrete, checkable instruction for next time. Future-you must be able to act on it.
4. **Classify scope** (see table).
5. **Dedup.** Search existing lessons for the same root cause. If found → *update/sharpen* it, don't add a duplicate.
6. **Write it** in the right place + register the pointer.

## Scope Routing

| Lesson kind | Where it goes |
|---|---|
| Specific to THIS project (a file, API, convention, hardware quirk) | The project memory dir (where this project's `MEMORY.md` lives, if any), as a `feedback`-type note + a one-line pointer in `MEMORY.md`. Follow the existing project memory format. |
| General behavior, applies to ANY project (process, tooling, reasoning habit) | The global lessons file: `$CLAUDE_CONFIG_DIR/lessons/lessons.md` (default `~/.claude/lessons/lessons.md`), appended **after** the `<!-- lessons-start -->` marker. |
| Both | Write the general rule global; add a project-specific note linking to it. |

## Lesson Format (global `lessons.md`)

Store the tersest form that still prevents the repeat: **one bullet** per lesson — the trigger/scope in bold, then the rule with the cause/why folded in as a short parenthetical. No date, no title header. Append after the `<!-- lessons-start -->` marker:

```markdown
- **<trigger/scope>:** <rule, with the why folded in (cause → consequence)>.
```

Example:

```markdown
- **Workflow scripts:** never backtick inside template-literal prompt (closes early → parse fail). Build strings as single-quoted lines joined '\n'.
```

**Compression style — caveman-ultra (always on, every writer, no toggle, no dependency on any caveman plugin):** write each bullet in caveman-ultra — drop articles (a/an/the) and filler (just/really/basically/simply); fragments fine; `→` for cause→effect. This governs ONLY the lesson bullet text; it never changes how you write code, commits, or any other output. KEEP EXACT, never compress away: code identifiers, flags, file paths, quoted error strings, and the actionable rule itself. Technical accuracy beats brevity. Goal: fewest tokens that still prevent the repeat.

You still **find the root cause** while analyzing — that is how you derive a good rule — you just do not store it as a separate field. Routine writes only **append** the bullet (after a dedup check); grouping under `##` theme headers is handled by consolidation, so a normal write never has to find or create a section. If an obvious matching `##` group already exists, append under it; otherwise append at the end.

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
5. Rewrite every entry into the terse one-bullet **caveman-ultra** form (drop articles/filler, fragments, `→`; keep identifiers/flags/paths/error-strings/rule exact; no date, no `###` header). Caveman applies to the bullet text only — never to code.
6. Prune stale, one-off, or low-value entries.
7. Write the result back in place (header + marker + regrouped body).
8. Return ONLY a one-line receipt: `consolidated: <oldEntries>→<newEntries> entries, <oldChars>→<newChars> chars`.

Do NOT let the subagent invent new lessons or change a rule's meaning — only reorganize, merge, compress, and prune. Show the receipt to the user.

## How It Loads Back (so the lesson actually works)

- Global lessons: the plugin's `SessionStart` hook (`lesson-recall`) injects everything after `<!-- lessons-start -->` into every new session.
- Project lessons: that project's `MEMORY.md` is loaded each session by your runtime, if it uses one.

The capture is only half the system — these hooks are what prevent the repeat. If a hook is missing, lessons rot unused.

## Common Mistakes

- **Recording a symptom, not a cause.** "Used wrong port" → useless. "Didn't check the running config before assuming the port" → reusable.
- **Logging requirement changes as errors.** The user wanting something different is not a mistake you made.
- **Duplicating instead of sharpening.** Same cause twice = the rule wasn't clear enough the first time. Fix the original.
- **Vague rules.** "Be more careful" changes nothing. Name the check to run.
