---
description: Consolidate the global lessons file (group, merge, compress, prune) via a subagent
---

Invoke the `lesson-learned` skill in **consolidate mode**.

Dispatch a single `general-purpose` subagent to reorganize the global lessons file
(`$CLAUDE_CONFIG_DIR/lessons/lessons.md`, default `~/.claude/lessons/lessons.md`):

- Back up to `lessons.md.bak` first.
- Operate only on the text after the `<!-- lessons-start -->` marker.
- Group lessons under `##` theme headers, merge duplicates, rewrite each into the terse
  one-bullet **caveman-ultra** form (`- **trigger:** rule with why inline`; drop
  articles/filler, fragments, `→`; keep identifiers/error-strings/rule exact; no dates,
  no titles), prune stale/low-value entries, write the result back.
- Return only a one-line receipt; show it to the user.

Do not invent or reinterpret lessons — only reorganize, merge, compress, and prune.
