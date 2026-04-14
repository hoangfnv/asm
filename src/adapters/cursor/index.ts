import fs from "node:fs/promises";
import path from "node:path";
import { logger } from "../../core/logger.js";
import type { McpServerConfig, SettingKind } from "../../core/types.js";

const TARGET = "cursor";

export { TARGET as CURSOR_TARGET };

/** Repo-root file Cursor reads for agent instructions (symlink to canonical readme). */
export const CURSOR_AGENTS_FILE = "AGENTS.md";

/**
 * Cursor primary layout directory name under the project root (default `.cursor`).
 * Tests may set `ASM_TEST_LAYOUT_CURSOR` to a non-dot name when the runner cannot create `.cursor` under temp dirs.
 */
function cursorLayoutDirName(): string {
  return process.env.ASM_TEST_LAYOUT_CURSOR ?? ".cursor";
}

/** Cursor adapter layout: `.cursor/` (rules, commands, workflows, `mcp.json`, `.cursor/skills/`, …). */
export function cursorLayoutRoot(projectRoot: string): string {
  return path.join(projectRoot, cursorLayoutDirName());
}

/** Merge `mcps` from ai.json into target `mcp.json` under `mcpServers`. */
export async function mergeMcpsManifestIntoCursor(
  projectRoot: string,
  mcps: Record<string, McpServerConfig>,
): Promise<void> {
  const mcpPath = path.join(cursorLayoutRoot(projectRoot), "mcp.json");
  let existing: Record<string, unknown> = {};
  try {
    const raw = await fs.readFile(mcpPath, "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.mcpServers && typeof parsed.mcpServers === "object") {
      existing = { ...(parsed.mcpServers as Record<string, unknown>) };
    }
  } catch {
    // no file or invalid — start fresh
  }
  const merged = { ...existing, ...mcps };
  const out = { mcpServers: merged };
  await fs.mkdir(path.dirname(mcpPath), { recursive: true });
  await fs.writeFile(mcpPath, `${JSON.stringify(out, null, 2)}\n`, "utf8");
}

/** Copy file only (no symlink). Used for agents — real files expected under agents dir. */
export async function copyFileToDest(canonicalFile: string, destPath: string): Promise<void> {
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.rm(destPath, { force: true });
  await fs.copyFile(canonicalFile, destPath);
}

export interface LinkResult {
  /** True if symlink was created, false if file was copied */
  linked: boolean;
}

/**
 * Prefer symlink from `linkPath` → `canonicalFile`; on failure copy file.
 * Returns whether a symlink was created or a copy was made.
 */
export async function linkOrCopyFile(
  canonicalFile: string,
  linkPath: string,
): Promise<LinkResult> {
  await fs.mkdir(path.dirname(linkPath), { recursive: true });
  await fs.rm(linkPath, { force: true });
  try {
    const rel = path.relative(path.dirname(linkPath), canonicalFile);
    const relPosix = rel.split(path.sep).join("/");
    await fs.symlink(relPosix, linkPath, "file");
    return { linked: true };
  } catch (e) {
    const fileName = path.basename(linkPath);
    const errMsg = e instanceof Error ? e.message : String(e);
    logger.warn(
      `Could not create symlink for "${fileName}", using copy instead. ` +
        `Updates to the source file will not auto-propagate. (${errMsg})`,
    );
    await fs.copyFile(canonicalFile, linkPath);
    return { linked: false };
  }
}

/** Remove MCP server id from `mcpServers` in target `mcp.json` (no-op if missing). */
export async function removeMcpServerFromCursor(
  projectRoot: string,
  mcpName: string,
): Promise<void> {
  const mcpPath = path.join(cursorLayoutRoot(projectRoot), "mcp.json");
  let parsed: Record<string, unknown>;
  try {
    const raw = await fs.readFile(mcpPath, "utf8");
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return;
  }
  if (!parsed.mcpServers || typeof parsed.mcpServers !== "object" || Array.isArray(parsed.mcpServers)) {
    return;
  }
  const servers = { ...(parsed.mcpServers as Record<string, unknown>) };
  delete servers[mcpName];
  const out = { mcpServers: servers };
  await fs.mkdir(path.dirname(mcpPath), { recursive: true });
  await fs.writeFile(mcpPath, `${JSON.stringify(out, null, 2)}\n`, "utf8");
}

/** Undo `applyCursorLayout` for one setting (paths mirror install). */
export async function removeCursorLayout(
  projectRoot: string,
  kind: SettingKind,
  safeName: string,
): Promise<void> {
  const dotCursor = cursorLayoutRoot(projectRoot);

  switch (kind) {
    case "rule": {
      await fs.rm(path.join(dotCursor, "rules", `${safeName}.mdc`), { force: true });
      return;
    }
    case "skill": {
      await fs.rm(path.join(dotCursor, "skills", safeName), { recursive: true, force: true });
      return;
    }
    case "agent": {
      await fs.rm(path.join(dotCursor, "agents", `${safeName}.md`), { force: true });
      return;
    }
    case "command": {
      await fs.rm(path.join(dotCursor, "commands", `${safeName}.md`), { force: true });
      return;
    }
    case "workflow": {
      await fs.rm(path.join(dotCursor, "workflows", `${safeName}.md`), { force: true });
      return;
    }
    case "readme": {
      await fs.rm(path.join(projectRoot, CURSOR_AGENTS_FILE), { force: true });
      return;
    }
    case "mcp": {
      throw new Error("MCP entries are removed via removeMcpServerFromCursor, not removeCursorLayout");
    }
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unhandled kind: ${_exhaustive}`);
    }
  }
}

export async function applyCursorLayout(
  projectRoot: string,
  kind: SettingKind,
  _logicalName: string,
  safeName: string,
  canonicalFile: string,
): Promise<void> {
  const dotCursor = cursorLayoutRoot(projectRoot);

  switch (kind) {
    case "rule": {
      const dest = path.join(dotCursor, "rules", `${safeName}.mdc`);
      await linkOrCopyFile(canonicalFile, dest);
      return;
    }
    case "skill": {
      const dir = path.join(dotCursor, "skills", safeName);
      await fs.mkdir(dir, { recursive: true });
      const dest = path.join(dir, "SKILL.md");
      await linkOrCopyFile(canonicalFile, dest);
      return;
    }
    case "agent": {
      const dest = path.join(dotCursor, "agents", `${safeName}.md`);
      await copyFileToDest(canonicalFile, dest);
      return;
    }
    case "command": {
      const dest = path.join(dotCursor, "commands", `${safeName}.md`);
      await linkOrCopyFile(canonicalFile, dest);
      return;
    }
    case "workflow": {
      const dest = path.join(dotCursor, "workflows", `${safeName}.md`);
      await linkOrCopyFile(canonicalFile, dest);
      return;
    }
    case "readme": {
      const dest = path.join(projectRoot, CURSOR_AGENTS_FILE);
      await linkOrCopyFile(canonicalFile, dest);
      return;
    }
    case "mcp": {
      throw new Error("MCP entries are applied via mergeMcpsManifestIntoCursor, not applyCursorLayout");
    }
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unhandled kind: ${_exhaustive}`);
    }
  }
}
