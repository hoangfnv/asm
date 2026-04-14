# Command: `asm install`

## Purpose

Apply the **entire** `ai.json` manifest: materialize **`source`** entries into **`ai_source/`**, wire them into the **target** adapter layout, merge **`mcps`** into the target MCP config, run **`skills`** **`package`** rows (`npx skills add`) where applicable, then write **`ai-log.json`** for the **current manifest**. Rows that are already recorded in **`ai-log`** for the same **`kind`**, **`name`**, and **target** are **skipped** by default; use **`-f` / `--force`** to re-install everything.

---

## How to use

```text
asm install -t <target> [-f]
```

| Option | Description |
|--------|-------------|
| `-t`, `--target <id>` | **Required.** Target adapter id (e.g. `cursor`). |
| `-f`, `--force` | Re-apply every manifest row even if **`ai-log`** already contains the same kind, name, and target. Also replaces **`AGENTS.md`** when installing **`readme`** if that file already exists (see **`readme`** behavior below). |

**Working directory:** project root is **`process.cwd()`**.

---

## Behavior (under the hood)

1. **Validate target** — if the id is not implemented, **error** with a clear message (e.g. only `cursor` supported until more adapters exist).
2. **Read and validate `ai.json`** — see **`../ai-json.md`**. Missing file → error suggesting `asm init`. Duplicate names per kind **within the manifest** → **error**.
3. **Read existing `ai-log.json`** (if present) to detect per-row **duplicates** for this **target**: same **`kind`**, **`name`**, and **`target`** array containing the active target id.
4. **`readme` (optional top-level string):** If present, same duplicate / **`--force`** rules as other rows (same **`kind`** **`readme`** + **`name`** **`readme`** in **`ai-log`**). When applied:
   - Always fetch and write the canonical file **`ai_source/readme/readme.md`**.
   - **Cursor:** the adapter also publishes to repo-root **`AGENTS.md`** as a **symlink** to the canonical file (or a copy if symlinks fail). If **`AGENTS.md`** already exists and **`--force`** is **not** set: on a **TTY**, prompt to **[s]kip** (keep existing **`AGENTS.md`**) or **[o]verride** (replace); **non-TTY** skips updating **`AGENTS.md`** and prints a hint. **With `--force`**, replace **`AGENTS.md`** without prompting.
5. **Phase A — `source` rows:** For each array in order: `agents`, `skills`, `rules`, `commands`, `workflows`:
   - For each item with **`source`** (not **`package`**-only skills):
     - If **not** a duplicate for this target **or** **`--force`** — fetch bytes, write `ai_source/`, apply adapter. On failure (fetch, layout, or any thrown error), **skip** that row, print **`asm: skipped — …`**, and **do not** update the log line for that row from a successful run (see below).
     - If a **duplicate** (same kind + name + target in **`ai-log`**) and **not** **`--force`** — **skip** the work and **carry forward** the existing **`ai-log`** line for that row.
6. **Phase B — `mcps`:** For each MCP key in `mcps` (stable key order):
   - Same duplicate / force rules as above. Non-skipped MCPs are merged into the target MCP config (e.g. `.cursor/mcp.json`). Skipped duplicates keep their prior log line.
7. **Phase C — `package` (skills only):** For each **`skills`** item with **`package`**, run `npx skills add`:
   - Log a short message that **`npx skills add`** will run **if at least one** such row will actually run (not duplicate-skipped).
   - Duplicate / force / error handling as in phase A. Non-zero exit → **skip** that row with a clear error (same pattern as layout errors).
8. **Write `ai-log.json`** — top-level **`version`** from manifest **`version`**; **`items`** lists entries for the **current manifest**, in install order: for each manifest row either the **preserved** log line (duplicate skip), a **new** line from this run (**installed**), or—if apply failed—the **previous** log line for that kind+name+target when one exists (**skipped (target error)** while keeping audit history).

---

## `ai-log.json` semantics for install

- The file **reflects the current `ai.json`** only. Rows skipped as **duplicates** reuse the **existing** log record (same **`installedAt`** as before). Rows that hit **apply errors** keep the **previous** log line when **`ai-log`** already had one; otherwise no line is added for that row until a later successful install.
- **`asm: summary:`** — after a successful command completion, a header line then **one line per kind** (indented with `asm:   `) listing **`installed`**, **`skipped (duplicate)`**, **`skipped (target error)`**, and for **`readme`** **`skipped (readme target file exists)`** when **`AGENTS.md`** was not overwritten after **`ai_source`** was updated.

Full schema: **`../ai-log-json.md`**.

---

## CLI output

- Progress messages may include MCP merge and a banner before **`package`** skill installs when any such rows will run.
- **`asm: skipped — …`** for duplicate (implicit) or target/layout errors.
- **`asm: summary:`** — multi-line per-kind counts (see above).
- On success, the CLI also prints **`asm: install complete.`** (see `src/cli.ts`).

---

## Errors

- Unknown target, missing/invalid `ai.json`, **manifest-internal** duplicates → **error** (non-zero exit). Per-row fetch/layout / `npx skills` failures → **skip** with **`asm: skipped —`**; **`ai-log.json`** is still written (preserving prior lines for that row when possible). **`ai.json`** is never modified by **`install`**.

---

## Acceptance criteria (tests)

- **Unit:** `applySourceSetting` / `applyPackageSkillSetting` / ordering helpers — fetch, paths, log item shape.
- **Unit:** `install` phase ordering (source kinds → mcps → package skills) with mocks or temp dirs; duplicate skip and **`--force`**.
- **Command:** `asm install -t cursor` in a fixture project produces expected `ai_source/`, target files, and `ai-log.json`.
- **Command:** second `asm install` without **`-f`** skips duplicate rows and prints **`skipped (duplicate)`** in the summary.
