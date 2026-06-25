---
name: lesson-learned
description: Use when you made a mistake the user corrected, when a tool or test failure exposed a flaw in your reasoning, when a hook reminder flags a likely error, or when the user runs /lesson — any moment you should capture a mistake so you never repeat it.
---

# Lesson Learned

## Overview

Turn a mistake into a durable rule. Each time you err, record `what went wrong → root cause → corrective rule` into persistent memory so future sessions load it and you don't repeat it. Goal: get sharper and more precise over time.

**Core principle:** A lesson only counts if (a) it names a *root cause*, not just a symptom, and (b) it states a *rule* concrete enough to change future behavior.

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

Append after the `<!-- lessons-start -->` line:

```markdown
### <YYYY-MM-DD> — <short title>
- **Error:** what I did wrong (one line)
- **Root cause:** the generalizable cause
- **Rule:** the concrete rule to follow next time
- **Context:** (optional) trigger / where it applies
```

## Dedup & Pruning

- Before writing, scan the target file for a lesson with the same root cause. Merge into it (sharpen the rule, add the new context) instead of appending a near-copy.
- If `lessons.md` grows past ~40 entries or has stale/low-value items, prune: drop one-offs, merge overlaps. A tight list stays in context; a bloated one gets ignored.

## How It Loads Back (so the lesson actually works)

- Global lessons: the plugin's `SessionStart` hook (`lesson-recall`) injects everything after `<!-- lessons-start -->` into every new session.
- Project lessons: that project's `MEMORY.md` is loaded each session by your runtime, if it uses one.

The capture is only half the system — these hooks are what prevent the repeat. If a hook is missing, lessons rot unused.

## Common Mistakes

- **Recording a symptom, not a cause.** "Used wrong port" → useless. "Didn't check the running config before assuming the port" → reusable.
- **Logging requirement changes as errors.** The user wanting something different is not a mistake you made.
- **Duplicating instead of sharpening.** Same cause twice = the rule wasn't clear enough the first time. Fix the original.
- **Vague rules.** "Be more careful" changes nothing. Name the check to run.
