# Command: `asm remove`

## Purpose

Remove **one** manifest entry (**`kind` + `name`**) from **target adapter state**, then update **`ai-log.json`**. When **no** log rows remain for that **`kind` + `name`** (no target ids left), **`ai.json`** is updated (row removed) and, for **`source`**-backed array kinds, the canonical file under **`ai_source/`** is deleted when recorded in the log.

Field-level contracts: **`../ai-json.md`**, **`../ai-log-json.md`**.

---

## How to use

```text
asm remove [kind flags] -n <name> [-t <target>]
```

| Option | Description |
|--------|-------------|
| `-t`, `--target <id>` | **Optional.** If set, uninstall only this target id (must appear in **`ai-log`** for this item). If omitted, uninstall **every** target id listed in **`ai-log`** for this **`kind` + `name`**. |
| `-a`, `--agent` | Remove an **agent** (`agents`). |
| `-s`, `--skill` | Remove a **skill** (`skills`). |
| `-r`, `--rule` | Remove a **rule** (`rules`). |
| `-c`, `--commands` | Remove a **command** (`commands`). |
| `-w`, `--workflow` | Remove a **workflow** (`workflows`). |
| `-m`, `--mcp` | Remove an MCP server from **`mcps`**. |
| `-n`, `--name <name>` | **Required.** Logical name (MCP server id when using `-m`). |

**Kind flags:** exactly **one** of `-a`, `-s`, `-r`, `-c`, `-w`, `-m`. Any other count → **error**.

**Working directory:** project root is **`process.cwd()`**.

---

## Behavior (under the hood)

### Preconditions

- **`ai.json`** must contain the **`kind` + `name`** row (or **`mcps[name]`**). If not → **error** with a clear message; **no** files changed.
- There must be at least one **`ai-log`** row for this **`kind` + `name`** that matches the removal scope:
  - With **`-t`**: at least one log row whose **`target`** array includes that id. Otherwise → **error**; **no** files changed.
  - Without **`-t`**: at least one log row for this **`kind` + `name`** (any targets). Otherwise → **error**; **no** files changed.

### Target

- Unknown **`-t`** value → **error** (same supported set as **`install`** / **`add`**).
- If **`ai-log`** contains a target id this build does not support → **error** before mutating **`ai.json`**.

### Adapter uninstall (required before manifest/log/source updates)

1. Build the list of target ids to remove: either the single **`-t`** id (when passed) or the **distinct** ids across all **`ai-log`** rows for this **`kind` + `name`** (when **`-t`** is omitted).
2. For **each** id in that list, run uninstall for that scope: target layout / MCP where applicable; for **`skills`** with manifest **`package`**, run **`npx skills remove <package>`**; otherwise remove the adapter layout for that kind and name (e.g. Cursor files under **`.cursor/`**).
3. If **any** adapter step throws, the error propagates and **`ai.json`**, **`ai-log.json`**, and **`ai_source/`** are **not** updated by this command (note: earlier targets in the loop may already have been partially cleaned in the environment).

### Persisted updates (only after all adapter steps succeed)

1. **`ai-log.json`:** For each log item with this **`kind` + `name`**, remove every target id in the removal set from that item’s **`target`** array; **drop** the item if its **`target`** array becomes empty.
2. If **no** items remain for this **`kind` + `name`**:
   - Remove the row from **`ai.json`** (or delete **`mcps[name]`**).
   - If the manifest row used **`source`** (or **`skill`** with **`source`**, not **`package`**) and a matching log line had a **`source`** path under **`ai_source/`**, delete that file (best-effort).
3. Set **`ai-log.json`** **`version`** to the manifest **`version`** after mutation.

### CLI output

- On success: one line of the form **`asm: removed <kind> "<name>" from target "…"`** (or **`from targets …`** when multiple).

---

## Errors

- Wrong number of kind flags, unknown target, missing manifest row, missing **`ai-log`** scope for **`-t`** or for “all targets”, adapter failure — **error** with a clear message.

---

## Acceptance criteria (tests)

- **Command:** `asm remove` in a temp project with **`ai.json`** + **`ai-log`** removes adapter artifacts, then updates **`ai-log.json`**, and when no targets remain, updates **`ai.json`** and removes **`ai_source/`** when applicable.
- **Command:** missing manifest name or missing log scope exits non-zero with a clear message.
