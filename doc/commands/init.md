# Command: `asm init`

## Purpose

Create a **minimal `ai.json`** at the project root so the user can start adding agents, skills, rules, commands, workflows, and MCP servers without authoring JSON by hand. The scaffold includes **`"readme": ""`** (empty — set a path or URL when ready; see **`../ai-json.md`**).

---

## How to use

```text
asm init [--force]
```

| Option | Description |
|--------|-------------|
| `-f`, `--force` | Overwrite an existing `ai.json` if present. |

**Working directory:** project root is **`process.cwd()`**.

---

## Behavior (under the hood)

1. Resolve the manifest path: **`ai.json`** in the project root.
2. If **`ai.json` already exists** and **`--force`** is not set → **error** (message should include path and hint to use `--force`).
3. If **`--force`** or file does not exist → write **`ai.json`** with:
   - **`version`**: the **installed asm CLI semver** (same value as `asm --version` / `package.json` of the `asm` package), **not** a placeholder.
   - **`readme`**: empty string `""` (placeholder until the user sets a source).
   - **`agents`**, **`skills`**, **`rules`**, **`commands`**, **`workflows`**: empty arrays `[]`.
   - **`mcps`**: empty object `{}`.
4. Stable JSON formatting (pretty-print with trailing newline) as implemented by shared manifest writer.

---

## CLI output

On success, the CLI prints a short confirmation (e.g. that `ai.json` was written).

---

## Errors

- **Existing file without `--force`:** non-zero exit, clear error.
- **Filesystem errors** (permissions, etc.): propagate / exit non-zero.

---

## Acceptance criteria (tests)

- **Unit:** `scaffoldManifest` (or equivalent) produces the expected object shape and rejects empty version string.
- **Command:** `asm init` in a temp directory creates `ai.json` with correct `version` matching CLI semver, **`"readme": ""`**, and empty arrays / `mcps`.
- **Command:** second `asm init` without `--force` fails; with `--force` overwrites.
