# Command: `asm add`

## Purpose

Add **one** entry to **`ai.json`** (or update an existing row for the same kind + name), **apply** that change to the **target** immediately (override), and **merge** the corresponding line into **`ai-log.json`** (upsert when **`kind` + `name` + overlapping **target**).

Field-level contracts: **`../ai-json.md`**, **`../ai-log-json.md`**.

---

## How to use

```text
asm add -t <target> [kind flags] [options]
```

| Option | Description |
|--------|-------------|
| `-t`, `--target <id>` | **Required.** Target adapter id (e.g. `cursor`). |
| `-a`, `--agent` | Add an **agent** (`agents` array). |
| `-s`, `--skill` | Add a **skill** (`skills` array). |
| `-r`, `--rule` | Add a **rule** (`rules` array). |
| `-c`, `--commands` | Add to **`commands`** (Cursor slash commands; manifest key `commands`). |
| `-w`, `--workflow` | Add a **workflow** (`workflows` array). |
| `-m`, `--mcp` | Add an MCP server under **`mcps`** (key = server id). |
| `--readme` | Set the manifest **`readme`** field (project agent readme). Requires **`--source`**; do **not** use **`--name`**. |
| `-n`, `--name <name>` | Logical name (MCP server id when using `-m`). |
| `--source <ref>` | Repo-relative path or `https://…` to `.md` / `.mdc`. With **`--readme`**, sets **`readme`** to this ref. |
| `--package <name>` | **With `-s` / `--skill` only:** npm package name (manifest `package`; runs `npx skills add`). Mutually exclusive with `--source`. |
| `--url <url>` | With `-m`: shorthand for `{ "url": "<url>" }`. |
| `--mcp-config <json>` | With `-m`: full JSON object for the server config. |
| `-f`, `--force` | Re-apply even if **`ai-log`** already records the same kind, name, and target (non-interactive replace). |

**Kind flags:** at most **one** of `--readme`, `-a`, `-s`, `-r`, `-c`, `-w`, `-m`. If more than one is set → **error**.

**Working directory:** project root is **`process.cwd()`**.

---

## Behavior (under the hood)

### Target

- Unknown target → **error** (same as install).

### Duplicate detection (**`ai-log.json`**)

- A **duplicate** is an existing **`ai-log`** item with the same **`kind`**, **`name`**, and **`target`** array containing the active target id.
- **Default:** **skip** — **`ai.json`** is not updated, no apply. A short **skipped** message is printed.
- **TTY:** prompt **`[s]kip`** (default) or **`[u]pdate`** (re-apply for this run, equivalent to **`--force`** for that choice).
- **`-f` / `--force`:** proceed: update **`ai.json`** if needed and re-apply.

**Not** a duplicate: **`ai.json`** already contains the name for that kind but **`ai-log`** has no row for this target (e.g. log was deleted). Then **`asm add`** may **replace** the manifest row and install **without** **`--force`**.

### Interactive vs non-interactive

- If **stdin and stdout are TTY** and kind is omitted → **prompt** for kind (and other missing fields as implemented).
- If **not a TTY** → kind must be provided via flags; **`--name`** required where applicable (not for **`--readme`**); for **skills**, **`--source`** or **`--package`**; for **other** array kinds, **`--source`**; **`--url`** or **`--mcp-config`** for new MCP in non-interactive mode.

### Readme (`--readme`)

- Sets **`readme`** in **`ai.json`** to **`--source`** (path or URL), then runs the same apply path as **`asm install`** for readme (canonical under **`ai_source/readme/readme.md`**, Cursor → **`AGENTS.md`** symlink with skip/override behavior when **`AGENTS.md`** exists).
- **Duplicate** in **`ai-log`** for **`kind` `readme`** + **`name` `readme`** + target → same skip / **`--force`** / TTY rules as other kinds.
- Do **not** pass **`--name`** with **`--readme`**.

### MCP (`-m`)

- **`--name`** is the server id (key in `mcps`).
- **Duplicate** (same **`mcp`** + name + target in **`ai-log`):** skip unless **`--force`** or interactive update — on skip you do **not** need **`--url`** / **`--mcp-config`**.
- After validation: append or replace **`mcps[name]`** in **`ai.json`**, **`writeManifest`**, then **merge MCP** into target config, **`mergeLogEntry`** with `kind: "mcp"`.

### Array-backed kinds (agent, skill, rule, command, workflow)

1. **Resolve inputs:** For **`skill`**, exactly one of **`--source`** or **`--package`** (maps to manifest `package`; runs `npx skills add`). For **other** kinds, **`--source`** (manifest `source`). For **skills**, do not use both **`--source`** and **`--package`**.
2. **Duplicate** in **`ai-log`** for this target → skip unless **`--force`** / interactive update (see above).
3. If **`skip`** → return without changing files (except no partial writes).
4. If **`proceed`** → replace existing manifest row if present, else append.
5. **Validate** full manifest with `collectDuplicates` after mutation.
6. **Write `ai.json`**, then:
   - If `source` → **`applySourceSetting`** (same as install).
   - If **`skill`** and `package` → **`applyPackageSkillSetting`** (`npx skills add`).
7. If apply **fails**, **`ai.json`** is **reverted** to the pre-command snapshot, a clear **`asm: skipped — …`** error is printed, and **`mergeLogEntry`** is **not** called.
8. On success, **`mergeLogEntry`** — remove any existing item with conflicting **`kind` + `name` + overlapping `target`**, append new item (see **`../ai-log-json.md`**).

### Summary

- After **success**, **skip (duplicate)**, or **skip (target error)**, **`asm: summary:`** prints a header line then **one line per kind** with counts for **installed**, **skipped (duplicate)**, and **skipped (target error)**.

---

## CLI output

- Success messages for MCP vs array kinds should indicate **Added** vs **Updated** where applicable.
- Skip paths print a short **skipped** message and a multi-line **`asm: summary:`** (header + one line per kind).

---

## Errors

- Multiple kind flags, conflicting **`--source`** / **`--package`**, **`--package`** without **skills**, **`--url`** and **`--mcp-config`** together for MCP, invalid JSON, unknown kind from prompt, empty fields — **error** with clear message.

---

## Acceptance criteria (tests)

- **Unit:** manifest mutation helpers (append/replace), MCP config parsing, **`mergeLogEntry`** upsert by overlapping target.
- **Command:** `asm add` with flags in a temp project updates `ai.json`, applies adapter, updates `ai-log.json`.
- **Command:** duplicate behavior uses **`ai-log`** (skip / **`--force`**) as specified.
