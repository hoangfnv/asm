# asm (AI Settings Manager)

**asm** is a small **Node.js CLI** that installs declarative project tooling from a manifest. You describe entries in **`ai.json`**; **asm** materializes file-backed content under **`ai_source/`**, applies configuration for your chosen **target**, runs **`npx skills add`** for **`skills`** that declare **`package`**, and writes **`ai-log.json`** as an audit trail.

- **CLI-only** — no editor extension required  
- **Targets** — each **adapter** maps manifest entries onto that environment’s layout and merges **`mcps`** where supported (see **Supported targets** below)  
- **Trust model** — sources are expected to be **text** (`.md` / `.mdc`); **`skills`** may use **`package`** for `npx skills add` instead of **`source`**

For the full contract (fields, validation, terminology), see **[doc/global.md](./doc/global.md)**, **[doc/ai-json.md](./doc/ai-json.md)**, **[doc/ai-log-json.md](./doc/ai-log-json.md)**, and the per-command files in **[doc/commands/](./doc/commands/)**.

---

## Requirements

- **Node.js** 18+

---

## Supported targets

Use **`--target` / `-t`** with a **target id** for **`asm install`**, **`asm add`**, and optionally **`asm remove`** (omit **`-t`** on **`remove`** to act on every target id recorded in **`ai-log`** for that item). The id selects which adapter runs; it maps to a real-world editor or agent environment like this:

| Target id | IDE / product (real world) |
|-----------|----------------------------|
| `cursor` | **Cursor** — AI-native code editor |

Only the rows above are implemented in this release. Any other id fails with an “unknown target” error until an adapter is added.

---

## Installation

From a clone of this repository:

```bash
npm install
npm run build
```

Run the CLI globally via `npm link`:

```bash
npm link
```

Or run without linking:

```bash
node dist/cli.js --help
# or during development
npm run dev -- --help
```

---

## Quick start

1. Create a minimal **`ai.json`** at the project root:

```bash
asm init
```

This sets **`version`** to the **asm CLI semver** (same as `asm --version`) and writes **`"readme": ""`** plus empty collections per **[doc/ai-json.md](./doc/ai-json.md)**. Set **`readme`** to a path or URL when you want an agent readme. If **`ai.json`** already exists, pass **`-f` / `--force`** to overwrite.

Alternatively, start from this repo’s `ai.json` or compose one using **[doc/ai-json.md](./doc/ai-json.md)**.

2. From the project root, run:

```bash
asm install -t cursor
```

**`-t` / `--target`** is **required** — use a supported id from the table above. This resolves **`source`** entries, merges **`mcps`**, runs **`npx skills add`** for **`skills`** with **`package`** where needed, and updates **`ai-log.json`** (skipping rows already logged for that target unless **`-f`**).

---

## Commands

### `asm init`

Creates **`ai.json`** with **`version`**, **`"readme": ""`**, and empty fields per **[doc/ai-json.md](./doc/ai-json.md)**. Fill in **`readme`** with a source when you want a project agent readme.

| Option | Description |
|--------|-------------|
| `-f, --force` | Replace an existing **`ai.json`** |

### `asm install`

Applies the full manifest: **`readme`** (if non-empty after trim) → **`ai_source/readme/readme.md`** always; for Cursor, repo-root **`AGENTS.md`** is a **symlink** to that file when created (or a copy if symlinks fail), only if missing or after a TTY prompt when **`AGENTS.md`** already exists (**skip** vs **override**), or without asking when **`install --force`**. Then **`source`** rows → **`ai_source/`** + target layout; **`mcps`** → target config; **`skills`** **`package`** rows (`npx skills add`). Writes **`ai-log.json`** for the current manifest: rows already present in **`ai-log`** for the same **`kind`**, **`name`**, and **target** are **skipped** by default (previous log lines are kept). Pass **`-f` / `--force`** to re-apply every row (including replacing **`AGENTS.md`** when **`readme`** is installed). If applying a row fails (for example the target layout cannot be updated), that row is skipped with a clear error line; **`ai-log.json`** is still written for the run. After a successful run, **`asm: summary:`** lists **installed**, **skipped (duplicate)**, **skipped (target error)**, and for **`readme`** optionally **skipped (readme target file exists)** when **`AGENTS.md`** was left unchanged.

| Option | Description |
|--------|-------------|
| `-t, --target <id>` | Target adapter (**required**; see **Supported targets**) |
| `-f, --force` | Re-apply every manifest row even if **`ai-log`** already records the same kind, name, and target |

### `asm version`

Prints the installed CLI semver (same value as **`asm --version`** / **`-v`**).

### `asm add`

Adds **one** new item: updates **`ai.json`**, applies that item to the target (**override**), and **merges** a line into **`ai-log.json`** (upsert when **`kind` + `name` + target overlap).

Duplicate detection uses **`ai-log.json`**: if there is already a record with the same **`kind`**, **`name`**, and **target** id, the default is **skip** ( **`ai.json`** is unchanged). In a **TTY** you are prompted **`[s]kip`** (default) or **`[u]pdate`**. Pass **`-f` / `--force`** to re-apply and replace the **`ai-log`** entry for that target. If **`ai.json`** already lists the name but **`ai-log`** does not (for example the log was removed), **`asm add`** updates the manifest row without treating it as a log duplicate. If apply fails (target layout / install step), **`ai.json`** is reverted to its previous contents, a clear error is printed, and **`asm: summary:`** reports **skipped (target error)**. On success or skip, **`asm: summary:`** shows one line per kind (see install).

Pick **exactly one** kind flag (names match manifest arrays in **[doc/ai-json.md](./doc/ai-json.md)**):

| Kind | Short | Long |
|------|--------|------|
| (manifest `agents`) | `-a` | `--agent` |
| (manifest `skills`) | `-s` | `--skill` |
| (manifest `rules`) | `-r` | `--rule` |
| (manifest `commands`) | `-c` | `--commands` |
| (manifest `workflows`) | `-w` | `--workflow` |
| MCP server | `-m` | `--mcp` |
| Manifest **`readme`** | | `--readme` (use with **`--source`** only; no **`--name`**) |

Common options:

| Option | Description |
|--------|-------------|
| `-t, --target <id>` | Target (**required**; see **Supported targets**) |
| `-f, --force` | Re-apply even if **`ai-log`** already has the same kind, name, and target (non-interactive replace) |
| `-n, --name <name>` | Logical name (MCP server id when using `-m`) |
| `--source <ref>` | Repo-relative path or `https://…` to `.md` / `.mdc` |
| `--package <name>` | **Skills only:** npm package name (`npx skills add`). Mutually exclusive with `--source`. |
| `--url <url>` | With `-m`: shorthand for `{ "url": "..." }` |
| `--mcp-config <json>` | With `-m`: full JSON object for the server |

**Examples — file-backed**

```bash
asm add -t cursor -s --name my-skill --source ./docs/skill.md
asm add -t cursor -r --name style --source ./rules/style.mdc
asm add -t cursor --readme --source ./docs/agent-readme.md
```

**Examples — skill from npm package**

```bash
asm add -t cursor -s --name my-skill --package org/skills-package
```

**Examples — MCP**

```bash
asm add -t cursor -m --name my-server --url https://example.com/mcp
asm add -t cursor -m --name local-tool --mcp-config '{"command":"npx","args":["-y","@scope/mcp@latest"]}'
```

In a **TTY**, you can omit the kind or other fields and **asm** will prompt (including on **`ai-log`** duplicates unless **`-f`**). **`--target`** is always required for **`add`**. In **non-interactive** environments, pass **`-t`**, the kind, and other required flags explicitly; **`ai-log`** duplicates **skip** unless **`-f`**.

### `asm remove`

Removes **one** item by **`kind`** + **`--name`**: the adapter uninstalls real target config first; then **`ai-log.json`** is updated (target ids stripped or rows removed). When **no** log rows remain for that item, **`ai.json`** is updated and, for **`source`**-backed kinds, the file under **`ai_source/`** recorded in the log is deleted. Pass **`-t`** to remove only that target’s id from the log (and from **`ai.json`** / **`ai_source`** only when no target ids remain). Omit **`-t`** to remove **every** target id listed in **`ai-log`** for that **`kind` + `name`**. If the name is missing from **`ai.json`**, or there is no matching **`ai-log`** scope, the command exits with a clear error and does not change files.

Pick **exactly one** kind flag (same table as **`asm add`**). **`--name`** is required.

| Option | Description |
|--------|-------------|
| `-t, --target <id>` | Optional; omit to uninstall all target ids in **`ai-log`** for this item |
| `-n, --name <name>` | Logical name (MCP server id when using `-m`) |

### `asm --version`

Prints the CLI version (`-v` / `--version`). Equivalent to **`asm version`**.

---

## Manifest

**`ai.json`** is the human-edited manifest. Shape, kinds, and validation are defined in **[doc/ai-json.md](./doc/ai-json.md)**.

After install, you will typically see:

- **`ai_source/<kind>/…`** — canonical copies for **`source`**-backed entries  
- **Per-target paths** — layout and filenames depend on the active adapter (see **[doc/global.md](./doc/global.md)**)  
- **`ai-log.json`** — generated log (do not edit by hand)

**`skills`** with **`package`** are installed via **`npx skills add`** into the target layout (not copied under **`ai_source/`** for that row).

---

## Roadmap

The **v1** CLI surface documented under **[doc](./doc/)** (see **[doc/commands/](./doc/commands/)**) is implemented: **`init`**, **`install`**, **`add`**, **`remove`**, **`version`** (and global **`--version`**). Further work is adapter coverage, Windows link semantics, and optional tooling—see **Open implementation choices** in **[doc/global.md](./doc/global.md)**.

---

## Development

```bash
npm install
npm run build    # compile TypeScript to dist/
npm test
```

---

## License

Released under the **MIT License** — see [LICENSE](./LICENSE).
