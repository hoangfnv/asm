import readline from "node:readline/promises";
import fs from "node:fs/promises";
import path from "node:path";
import { stdin as input, stdout as output } from "node:process";
import {
  applyCursorLayout,
  CURSOR_AGENTS_FILE,
  mergeMcpsManifestIntoCursor,
} from "../../adapters/cursor/index.js";
import { fetchSource, runNpxSkills } from "../../core/fetch-source.js";
import { findLogEntryForTarget, logItemsConflictForMerge, readAiLogfile } from "../../core/ai-log.js";
import { collectDuplicates, readManifest } from "../../core/manifest.js";
import { sanitizeName } from "../../core/sanitize-name.js";
import {
  bumpSummary,
  createSummaryState,
  mergeSummaryState,
  printSummary,
  type SummaryState,
} from "../../core/summary.js";
import type { AiLogfile, LogItem, McpServerConfig, SettingKind } from "../../core/types.js";
import { MANIFEST_ARRAY_KEYS } from "../../core/types.js";

type ManifestSetting = { name: string; source?: string; package?: string };

function repoRelativePosix(projectRoot: string, absPath: string): string {
  return path.relative(projectRoot, absPath).split(path.sep).join("/");
}

export interface InstallOptions {
  projectRoot: string;
  /** Adapter ids (e.g. `cursor`). Applied in order; duplicates are ignored by the caller. */
  targets: string[];
  /** Re-apply every manifest row even if ai-log already has kind+name+target. */
  force?: boolean;
  /** Show what would be done without making changes. */
  dryRun?: boolean;
}

export interface DryRunItem {
  kind: SettingKind;
  name: string;
  target: string;
  action: "install" | "skip";
  reason?: string;
  files?: string[];
}

export interface ApplySourceSettingOptions {
  projectRoot: string;
  target: string;
  kind: SettingKind;
  name: string;
  source: string;
  installedAt: string;
}

/** Log name for manifest `readme` (single project-level agent readme). */
export const README_LOG_NAME = "readme";

/** Cursor: repo-root file produced from manifest `readme` (IDE convention). */
function cursorReadmeDestPath(projectRoot: string): string {
  return path.join(projectRoot, CURSOR_AGENTS_FILE);
}

/** Canonical materialized path under `ai_source/readme/`. */
export const README_CANONICAL_FILENAME = "readme.md";

/**
 * If repo-root **`AGENTS.md`** already exists: **`installForce`** replaces without asking; otherwise TTY prompts
 * **skip** vs **override**, and non-TTY skips linking and prints a hint.
 * @returns whether to link the canonical file to the Cursor readme destination (`AGENTS.md`).
 */
export async function resolveReadmeCursorDest(
  projectRoot: string,
  installForce: boolean,
): Promise<boolean> {
  const dest = cursorReadmeDestPath(projectRoot);
  try {
    await fs.access(dest);
  } catch {
    return true;
  }
  if (installForce) {
    return true;
  }
  if (!input.isTTY || !output.isTTY) {
    console.log(
      "asm: AGENTS.md already exists — skipped updating AGENTS.md (canonical is under ai_source/). Pass install --force to replace AGENTS.md.",
    );
    return false;
  }
  const rl = readline.createInterface({ input, output });
  try {
    const line = await rl.question(
      "AGENTS.md already exists. [s]kip (keep file) or [o]verride? (default: skip) ",
    );
    const t = line.trim().toLowerCase();
    if (t === "o" || t === "override") {
      return true;
    }
    console.log("asm: skipped writing AGENTS.md.");
    return false;
  } finally {
    rl.close();
  }
}

/** Install manifest `readme`: always write `ai_source/readme/readme.md`; for Cursor, symlink to repo-root `AGENTS.md` unless skipped. */
export async function applyReadmeEntry(opts: {
  projectRoot: string;
  target: string;
  source: string;
  installedAt: string;
  installForce: boolean;
}): Promise<{ item: LogItem; readmeDestSkipped: boolean }> {
  const { projectRoot, target, source, installedAt, installForce } = opts;
  const fetched = await fetchSource(projectRoot, source);
  const kindDir = path.join(projectRoot, "ai_source", "readme");
  await fs.mkdir(kindDir, { recursive: true });
  const canonicalPath = path.join(kindDir, README_CANONICAL_FILENAME);
  await fs.writeFile(canonicalPath, fetched.body, "utf8");

  let readmeDestSkipped = false;
  if (target === "cursor") {
    const copyDest = await resolveReadmeCursorDest(projectRoot, installForce);
    if (copyDest) {
      await applyCursorLayout(projectRoot, "readme", README_LOG_NAME, README_LOG_NAME, canonicalPath);
    } else {
      readmeDestSkipped = true;
    }
  } else {
    throw new Error(`Unknown target "${target}" for readme install`);
  }

  return {
    item: {
      kind: "readme",
      name: README_LOG_NAME,
      target: [target],
      installedAt,
      source: repoRelativePosix(projectRoot, canonicalPath),
    },
    readmeDestSkipped,
  };
}

/** Install one `source`-backed setting: write `ai_source/`, apply adapter, return log line. */
export async function applySourceSetting(opts: ApplySourceSettingOptions): Promise<LogItem> {
  const { projectRoot, target, kind, name, source, installedAt } = opts;
  const safe = sanitizeName(name);
  const fetched = await fetchSource(projectRoot, source);
  const fileName = `${safe}${fetched.ext}`;
  const kindDir = path.join(projectRoot, "ai_source", pluralDir(kind));
  await fs.mkdir(kindDir, { recursive: true });
  const canonicalPath = path.join(kindDir, fileName);
  await fs.writeFile(canonicalPath, fetched.body, "utf8");

  await applyCursorLayout(projectRoot, kind, name, safe, canonicalPath);

  return {
    kind,
    name,
    target: [target],
    installedAt,
    source: repoRelativePosix(projectRoot, canonicalPath),
  };
}

/** Skill installed from manifest `package` — `npx skills add <package>`. */
export async function applyPackageSkillSetting(opts: {
  projectRoot: string;
  target: string;
  name: string;
  package: string;
  installedAt: string;
}): Promise<LogItem> {
  const { projectRoot, target, name, package: pkg, installedAt } = opts;
  console.log(`asm: running npx skills add for package "${pkg}"…`);
  await runNpxSkills(projectRoot, "add", pkg);
  return {
    kind: "skill",
    name,
    target: [target],
    installedAt,
    package: pkg,
  };
}

export async function applyMcpEntry(
  projectRoot: string,
  target: string,
  mcpName: string,
  config: McpServerConfig,
  installedAt: string,
): Promise<LogItem> {
  await mergeMcpsManifestIntoCursor(projectRoot, { [mcpName]: config });
  return {
    kind: "mcp",
    name: mcpName,
    target: [target],
    installedAt,
  };
}

function formatApplyError(kind: SettingKind, name: string, target: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return `asm: skipped — ${kind} "${name}" for target "${target}": target layout or install step failed (${msg})`;
}

async function installOneTarget(
  projectRoot: string,
  manifest: Awaited<ReturnType<typeof readManifest>>,
  existingItems: LogItem[],
  target: string,
  force: boolean | undefined,
  now: string,
): Promise<{ produced: LogItem[]; summary: SummaryState }> {
  if (target !== "cursor") {
    throw new Error(`Unknown target "${target}". Only "cursor" is supported in this version.`);
  }

  const produced: LogItem[] = [];
  const summary = createSummaryState();

  if (manifest.readme) {
    const prev = findLogEntryForTarget(existingItems, "readme", README_LOG_NAME, target);
    if (prev && !force) {
      produced.push(prev);
      bumpSummary(summary, "readme", "skipped_duplicate");
    } else {
      try {
        const { item, readmeDestSkipped } = await applyReadmeEntry({
          projectRoot,
          target,
          source: manifest.readme,
          installedAt: now,
          installForce: !!force,
        });
        produced.push(item);
        bumpSummary(
          summary,
          "readme",
          readmeDestSkipped ? "skipped_readme_dest" : "installed",
        );
      } catch (e) {
        console.error(formatApplyError("readme", README_LOG_NAME, target, e));
        bumpSummary(summary, "readme", "skipped_target_error");
        const fallback = findLogEntryForTarget(existingItems, "readme", README_LOG_NAME, target);
        if (fallback) produced.push(fallback);
      }
    }
  }

  for (const { key, kind } of MANIFEST_ARRAY_KEYS) {
    const list = (manifest[key] as ManifestSetting[] | undefined) ?? [];
    for (const setting of list) {
      if (!setting.source) continue;

      const prev = findLogEntryForTarget(existingItems, kind, setting.name, target);
      if (prev && !force) {
        produced.push(prev);
        bumpSummary(summary, kind, "skipped_duplicate");
        continue;
      }
      try {
        const item = await applySourceSetting({
          projectRoot,
          target,
          kind,
          name: setting.name,
          source: setting.source!,
          installedAt: now,
        });
        produced.push(item);
        bumpSummary(summary, kind, "installed");
      } catch (e) {
        console.error(formatApplyError(kind, setting.name, target, e));
        bumpSummary(summary, kind, "skipped_target_error");
        const fallback = findLogEntryForTarget(existingItems, kind, setting.name, target);
        if (fallback) produced.push(fallback);
      }
    }
  }

  const mcps = manifest.mcps ?? {};
  const mcpNames = Object.keys(mcps).sort();
  for (const mcpName of mcpNames) {
    const prev = findLogEntryForTarget(existingItems, "mcp", mcpName, target);
    if (prev && !force) {
      produced.push(prev);
      bumpSummary(summary, "mcp", "skipped_duplicate");
      continue;
    }
    try {
      const item = await applyMcpEntry(projectRoot, target, mcpName, mcps[mcpName], now);
      produced.push(item);
      bumpSummary(summary, "mcp", "installed");
    } catch (e) {
      console.error(formatApplyError("mcp", mcpName, target, e));
      bumpSummary(summary, "mcp", "skipped_target_error");
      const fallback = findLogEntryForTarget(existingItems, "mcp", mcpName, target);
      if (fallback) produced.push(fallback);
    }
  }

  const hasPackageSkills = ((manifest.skills as ManifestSetting[] | undefined) ?? []).some((t) => t.package);
  const willRunPackageSkills =
    hasPackageSkills &&
    ((manifest.skills as ManifestSetting[] | undefined) ?? []).some((setting) => {
      if (!setting.package) return false;
      const prev = findLogEntryForTarget(existingItems, "skill", setting.name, target);
      return force || !prev;
    });
  if (willRunPackageSkills) {
    console.log("asm: running npx skills add for package-backed skills (after source + MCP)…");
  }

  const skillList = (manifest.skills as ManifestSetting[] | undefined) ?? [];
  for (const setting of skillList) {
    if (!setting.package) continue;

    const prev = findLogEntryForTarget(existingItems, "skill", setting.name, target);
    if (prev && !force) {
      produced.push(prev);
      bumpSummary(summary, "skill", "skipped_duplicate");
      continue;
    }
    try {
      const item = await applyPackageSkillSetting({
        projectRoot,
        target,
        name: setting.name,
        package: setting.package,
        installedAt: now,
      });
      produced.push(item);
      bumpSummary(summary, "skill", "installed");
    } catch (e) {
      console.error(formatApplyError("skill", setting.name, target, e));
      bumpSummary(summary, "skill", "skipped_target_error");
      const fallback = findLogEntryForTarget(existingItems, "skill", setting.name, target);
      if (fallback) produced.push(fallback);
    }
  }

  return { produced, summary };
}

function collectDryRunPlan(
  manifest: Awaited<ReturnType<typeof readManifest>>,
  existingItems: LogItem[],
  targets: string[],
  force: boolean | undefined,
): DryRunItem[] {
  const items: DryRunItem[] = [];

  for (const target of targets) {
    // Check readme
    if (manifest.readme) {
      const prev = findLogEntryForTarget(existingItems, "readme", README_LOG_NAME, target);
      if (prev && !force) {
        items.push({
          kind: "readme",
          name: README_LOG_NAME,
          target,
          action: "skip",
          reason: "already installed",
        });
      } else {
        items.push({
          kind: "readme",
          name: README_LOG_NAME,
          target,
          action: "install",
          files: ["ai_source/readme/readme.md", "AGENTS.md"],
        });
      }
    }

    // Check array-backed kinds
    for (const { key, kind } of MANIFEST_ARRAY_KEYS) {
      const list = (manifest[key] as ManifestSetting[] | undefined) ?? [];
      for (const setting of list) {
        const prev = findLogEntryForTarget(existingItems, kind, setting.name, target);
        if (prev && !force) {
          items.push({
            kind,
            name: setting.name,
            target,
            action: "skip",
            reason: "already installed",
          });
        } else {
          const files: string[] = [];
          if (setting.source) {
            files.push(`ai_source/${pluralDir(kind)}/${sanitizeName(setting.name)}.md`);
          }
          items.push({
            kind,
            name: setting.name,
            target,
            action: "install",
            files: files.length > 0 ? files : undefined,
          });
        }
      }
    }

    // Check MCPs
    const mcps = manifest.mcps ?? {};
    for (const mcpName of Object.keys(mcps).sort()) {
      const prev = findLogEntryForTarget(existingItems, "mcp", mcpName, target);
      if (prev && !force) {
        items.push({
          kind: "mcp",
          name: mcpName,
          target,
          action: "skip",
          reason: "already installed",
        });
      } else {
        items.push({
          kind: "mcp",
          name: mcpName,
          target,
          action: "install",
          files: [".cursor/mcp.json"],
        });
      }
    }
  }

  return items;
}

function printDryRunPlan(items: DryRunItem[]): void {
  console.log("asm: dry-run mode — no changes will be made\n");

  const toInstall = items.filter((i) => i.action === "install");
  const toSkip = items.filter((i) => i.action === "skip");

  if (toInstall.length > 0) {
    console.log("Would install:");
    for (const item of toInstall) {
      const files = item.files ? ` → ${item.files.join(", ")}` : "";
      console.log(`  ${item.kind} "${item.name}" (target: ${item.target})${files}`);
    }
    console.log();
  }

  if (toSkip.length > 0) {
    console.log("Would skip:");
    for (const item of toSkip) {
      console.log(`  ${item.kind} "${item.name}" (target: ${item.target}) — ${item.reason}`);
    }
    console.log();
  }

  console.log(`Summary: ${toInstall.length} to install, ${toSkip.length} to skip`);
}

export async function install(opts: InstallOptions): Promise<void> {
  const { projectRoot, targets, force, dryRun } = opts;
  if (targets.length === 0) {
    throw new Error("install requires at least one target.");
  }

  const manifest = await readManifest(projectRoot);
  const dup = collectDuplicates(manifest);
  if (dup) throw new Error(dup);

  const existingLog = await readAiLogfile(projectRoot);

  // Dry-run mode: just show what would happen
  if (dryRun) {
    const plan = collectDryRunPlan(manifest, existingLog.items, targets, force);
    printDryRunPlan(plan);
    return;
  }

  let acc: LogItem[] = [...existingLog.items];
  const now = new Date().toISOString();
  const summary = createSummaryState();

  for (const target of targets) {
    const { produced, summary: round } = await installOneTarget(
      projectRoot,
      manifest,
      acc,
      target,
      force,
      now,
    );
    for (const item of produced) {
      acc = acc.filter((i) => !logItemsConflictForMerge(i, item));
      acc.push(item);
    }
    mergeSummaryState(summary, round);
  }

  const log: AiLogfile = {
    version: manifest.version,
    items: acc,
  };
  const logPath = path.join(projectRoot, "ai-log.json");
  await fs.writeFile(logPath, `${JSON.stringify(log, null, 2)}\n`, "utf8");

  printSummary(summary);
}

function pluralDir(kind: SettingKind): string {
  const map: Record<SettingKind, string> = {
    readme: "readme",
    agent: "agents",
    skill: "skills",
    rule: "rules",
    command: "commands",
    mcp: "mcps",
    workflow: "workflows",
  };
  return map[kind];
}
