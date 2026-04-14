# Command: `asm version` and global `--version` / `-v`

## Purpose

Expose the **installed asm package semver** so users and scripts can pin or verify the CLI version. This value must match the **`version`** field written into **`ai.json`** by **`asm init`** (see **`init.md`** in this folder).

---

## How to use

### Subcommand

```text
asm version
```

No options. Prints the semver to **stdout** with a trailing newline.

### Global options (root program)

```text
asm -v
asm --version
```

These are **Commander** global options on the root `asm` program (not the `version` subcommand). They must print the **same semver** as `asm version`.

**Implementation note:** the version string is read from the repo **`package.json`** via **`src/core/pkg-version.ts`** (resolved relative to the compiled output layout).

---

## Behavior (under the hood)

1. Resolve the **installed** `asm` package version (not the project’s `manifest.version` in `ai.json`).
2. Print to stdout **only** the version string (no extra banner for this command).

---

## Errors

- **Corrupt or missing package metadata** when resolving version — should fail gracefully or surface a clear error (implementation-defined; prefer non-zero exit if unrecoverable).

---

## Acceptance criteria (tests)

- **Unit:** `asmPackageVersion()` (or equivalent) returns the `package.json` version string.
- **Command:** `asm version` prints semver.
- **Command:** `asm --version` and `asm -v` print the same semver as `asm version`.
