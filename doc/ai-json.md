# Specification: `ai.json` (manifest)

Human-edited manifest at the project root. **`asm init`** creates a minimal file; **`asm add`** appends or updates entries; **`asm install`** reads and applies the full document.

---

## Top-level fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `version` | string | yes | Manifest version string (trimmed on read). |
| `readme` | string | no | Repo-relative path or `http(s)` URL to markdown for the **project agent readme** (same source rules as item `source`). **`""`** means unset — **`asm install`** skips the readme step. When non-empty after trim, **`asm install`** writes **`ai_source/readme/readme.md`** and, for the Cursor target, symlinks **`AGENTS.md`** (relative link) to that file (or copies if symlinks are unavailable). **`asm init`** writes **`"readme": ""`**. |
| `agents`, `skills`, `rules`, `commands`, `workflows` | array | no | Default omitted or empty arrays; each element is an **item** (see below). |
| `mcps` | object | no | Map **MCP server id → config object** (shape depends on target). Omitted or `{}` if unused. |

---

## Item shape (each element in the five arrays)

Applies to **`agents`**, **`skills`**, **`rules`**, **`commands`**, and **`workflows`**.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | yes | Logical name (trimmed); must be unique **per kind** within the manifest (see validation). |
| `source` | string | conditional | Repo-relative path or `http(s)` URL to a `.md` / `.mdc` resource. Required for **agents**, **rules**, **commands**, and **workflows**. For **`skills`**, use **`source`** or **`package`**. |
| `package` | string | conditional | **Skills only:** npm package name (or package-style ref) for `npx skills add <package>` / `npx skills remove <package>`. Mutually exclusive with `source`. |

Each item has **`name`** plus **`source`**, except **`skills`** may use **`package`** instead of **`source`**. Other JSON keys on the object are ignored on read.

---

## `mcps` object

Keys are MCP server **ids** (non-empty after trim). Values are **JSON objects** (not arrays). The active target adapter merges these into that target’s MCP configuration (e.g. Cursor’s `mcpServers`).

---

## Validation (manifest read)

- JSON must parse; root must be an object.
- `version` must be a non-empty string (after trim).
- `readme`, if present, must be a string (trimmed on read; **`""`** or whitespace-only is allowed and treated as empty).
- Each array field, if present, must be an array of objects with:
  - `name`: non-empty string
  - **Skills:** exactly one of `source` or `package` (strings).
  - **Other array kinds:** `source` (string) required; `package` is invalid.
- **`mcps`:** if present, must be a non-array object; each key trimmed non-empty; each value a non-array object.
- **Duplicate names:** within each array kind, duplicate `name` → **error** (`collectDuplicates`-style check).

---

## Example (minimal)

```json
{
  "version": "1.0.0",
  "readme": "",
  "agents": [],
  "skills": [
    {
      "name": "code-review",
      "source": "https://example.com/skills/code-review.mdc"
    }
  ],
  "rules": [],
  "commands": [],
  "mcps": {},
  "workflows": []
}
```

---

## Related

- Cross-cutting product context: **`doc/global.md`**
- Install log produced from this manifest: **`doc/ai-log-json.md`**
