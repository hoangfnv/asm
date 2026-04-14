import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import {
  applyMcpEntry,
  applyPackageSkillSetting,
  applyReadmeEntry,
  applySourceSetting,
  README_LOG_NAME,
} from "../install/install.js";
import { collectDuplicates, parseMcpsObject, readManifest, writeManifest } from "../../core/manifest.js";
import { findLogEntryForTarget, mergeLogEntry, readAiLogfile } from "../../core/ai-log.js";
import { bumpSummary, createSummaryState, printSummary } from "../../core/summary.js";
import type { AiManifest, AiSetting, McpServerConfig } from "../../core/types.js";

export type AddKind =
  | "readme"
  | "agent"
  | "skill"
  | "rule"
  | "command"
  | "workflow"
  | "mcp";

export interface AddOptions {
  projectRoot: string;
  /** Adapter ids; applied in order (deduped by CLI). */
  targets: string[];
  /** Exactly one kind flag, or omit for interactive (TTY). */
  kind?: AddKind;
  name?: string;
  source?: string;
  /** npm package name for `skills` only (`npx skills add` / manifest `package`). */
  package?: string;
  /** For `--mcp`: `{ "url": "..." }` shorthand. */
  url?: string;
  /** For `--mcp`: full JSON object string. */
  mcpConfig?: string;
  /** Replace if ai-log already has kind + name + target (skip prompts; non-interactive update). */
  force?: boolean;
  /** Show what would be done without making changes. */
  dryRun?: boolean;
}

function manifestArrayKey(kind: Exclude<AddKind, "mcp" | "readme">): keyof AiManifest {
  const map: Record<Exclude<AddKind, "mcp" | "readme">, keyof AiManifest> = {
    agent: "agents",
    skill: "skills",
    rule: "rules",
    command: "commands",
    workflow: "workflows",
  };
  return map[kind];
}

function settingExists(manifest: AiManifest, kind: AddKind, name: string): boolean {
  if (kind === "mcp") {
    return manifest.mcps !== undefined && name in manifest.mcps;
  }
  if (kind === "readme") {
    return false;
  }
  const key = manifestArrayKey(kind);
  const list = manifest[key] as AiSetting[] | undefined;
  return (list ?? []).some((t) => t.name === name);
}

function appendSetting(
  manifest: AiManifest,
  kind: Exclude<AddKind, "mcp" | "readme">,
  setting: AiSetting,
): AiManifest {
  const key = manifestArrayKey(kind);
  const next = [...((manifest[key] as AiSetting[] | undefined) ?? []), setting];
  return { ...manifest, [key]: next };
}

function appendMcp(
  manifest: AiManifest,
  name: string,
  config: McpServerConfig,
): AiManifest {
  const mcps = { ...(manifest.mcps ?? {}), [name]: config };
  return { ...manifest, mcps };
}

function replaceSetting(
  manifest: AiManifest,
  kind: Exclude<AddKind, "mcp" | "readme">,
  setting: AiSetting,
): AiManifest {
  const key = manifestArrayKey(kind);
  const list = (manifest[key] as AiSetting[] | undefined) ?? [];
  const next = list.map((t) => (t.name === setting.name ? setting : t));
  return { ...manifest, [key]: next };
}

function duplicateLabel(kind: AddKind, name: string): string {
  if (kind === "mcp") {
    return `MCP server "${name}"`;
  }
  if (kind === "readme") {
    return "Readme";
  }
  return `A ${kind} named "${name}"`;
}

/**
 * Duplicate = same kind + name + target already in ai-log. Default skip; `--force` or interactive [u]pdate proceeds.
 */
async function resolveLogDuplicate(
  logDup: boolean,
  opts: Pick<AddOptions, "force">,
  rl: readline.Interface | undefined,
  kind: AddKind,
  name: string,
  target: string,
): Promise<"skip" | "proceed"> {
  if (!logDup) return "proceed";
  if (opts.force) return "proceed";
  const label = duplicateLabel(kind, name);
  if (rl) {
    const line = await rl.question(
      `${label} is already recorded in ai-log for target "${target}". [s]kip (default) or [u]pdate? `,
    );
    const t = line.trim().toLowerCase();
    if (t === "u" || t === "update") return "proceed";
    console.log(`asm: skipped — ${label}.`);
    return "skip";
  }
  console.log(
    `asm: skipped — ${label} (already in ai-log for target "${target}"). Pass --force to replace.`,
  );
  return "skip";
}

function cloneManifest(m: AiManifest): AiManifest {
  return JSON.parse(JSON.stringify(m)) as AiManifest;
}

async function promptKind(rl: readline.Interface): Promise<AddKind> {
  const line = await rl.question(
    "Kind (readme, agent, skill, rule, command, workflow, mcp): ",
  );
  const t = line.trim().toLowerCase();
  const allowed: AddKind[] = ["readme", "agent", "skill", "rule", "command", "workflow", "mcp"];
  if (!allowed.includes(t as AddKind)) {
    throw new Error(`Unknown kind "${line.trim()}". Expected one of: ${allowed.join(", ")}`);
  }
  return t as AddKind;
}

async function promptName(rl: readline.Interface): Promise<string> {
  const n = await rl.question("Name: ");
  const t = n.trim();
  if (!t) throw new Error("Name is required");
  return t;
}

async function promptSource(rl: readline.Interface): Promise<string> {
  const source = await rl.question("Source (relative path or https URL to .md / .mdc): ");
  const s = source.trim();
  if (!s) throw new Error("source is empty");
  return s;
}

async function promptSourceOrPackage(rl: readline.Interface): Promise<{ source?: string; package?: string }> {
  const mode = (
    await rl.question("Source path/URL, or (p)ackage name for npx skills add? [source]: ")
  )
    .trim()
    .toLowerCase();
  if (mode === "p" || mode === "package" || mode === "pkg") {
    const p = await rl.question("npm package name: ");
    const t = p.trim();
    if (!t) throw new Error("package is empty");
    return { package: t };
  }
  const source = await rl.question("Source (relative path or https URL to .md / .mdc): ");
  const s = source.trim();
  if (!s) throw new Error("source is empty");
  return { source: s };
}

function printAddDryRun(kind: AddKind, name: string, targets: string[], action: "add" | "update" | "skip", reason?: string): void {
  console.log("asm: dry-run mode — no changes will be made\n");
  if (action === "skip") {
    console.log(`Would skip: ${kind} "${name}" — ${reason}`);
  } else {
    console.log(`Would ${action}: ${kind} "${name}" for targets: ${targets.join(", ")}`);
  }
}

export async function add(opts: AddOptions): Promise<void> {
  const { projectRoot, targets, dryRun } = opts;
  if (targets.length === 0) {
    throw new Error("add requires at least one target.");
  }
  for (const target of targets) {
    if (target !== "cursor") {
      throw new Error(`Unknown target "${target}". Only "cursor" is supported in this version.`);
    }
  }

  const tty = process.stdin.isTTY && process.stdout.isTTY;
  const rl = tty && !dryRun ? readline.createInterface({ input, output }) : undefined;

  try {
    let kind = opts.kind;
    if (!kind) {
      if (!rl) {
        throw new Error(
          "Specify a kind: --readme, -a/--agent, -s/--skill, -r/--rule, -c/--commands, -w/--workflow, or -m/--mcp",
        );
      }
      kind = await promptKind(rl);
    }

    const manifest = await readManifest(projectRoot);

    if (kind === "readme") {
      if (opts.url || opts.mcpConfig || opts.package) {
        throw new Error("--readme only uses --source (not --url, --mcp-config, or --package)");
      }
      if (opts.name?.trim()) {
        throw new Error("Do not use --name with --readme");
      }
      let readmeSource = opts.source?.trim();
      if (!readmeSource) {
        if (!rl) {
          throw new Error("Provide --source in non-interactive mode");
        }
        readmeSource = await promptSource(rl);
      }

      const hadReadme = !!manifest.readme?.trim();

      // Dry-run mode for readme
      if (dryRun) {
        const log = await readAiLogfile(projectRoot);
        const allDup = targets.every(
          (t) => findLogEntryForTarget(log.items, "readme", README_LOG_NAME, t) !== undefined,
        );
        if (allDup && !opts.force) {
          printAddDryRun("readme", README_LOG_NAME, targets, "skip", "already installed for all targets");
        } else {
          printAddDryRun("readme", README_LOG_NAME, targets, hadReadme ? "update" : "add");
        }
        return;
      }

      const nextManifest: AiManifest = { ...manifest, readme: readmeSource };
      const dup = collectDuplicates(nextManifest);
      if (dup) throw new Error(dup);

      const manifestBefore = cloneManifest(manifest);
      const s = createSummaryState();
      const now = new Date().toISOString();
      const rowVerb = hadReadme ? "Updated" : "Added";
      let manifestWritten = false;
      let readmeApplySuccesses = 0;

      for (const target of targets) {
        const log = await readAiLogfile(projectRoot);
        const logDup =
          findLogEntryForTarget(log.items, "readme", README_LOG_NAME, target) !== undefined;
        const readmeAction = await resolveLogDuplicate(
          logDup,
          opts,
          rl,
          "readme",
          README_LOG_NAME,
          target,
        );
        if (readmeAction === "skip") {
          bumpSummary(s, "readme", "skipped_duplicate");
          continue;
        }

        if (!manifestWritten) {
          await writeManifest(projectRoot, nextManifest);
          manifestWritten = true;
        }

        try {
          const { item, readmeDestSkipped } = await applyReadmeEntry({
            projectRoot,
            target,
            source: readmeSource,
            installedAt: now,
            installForce: !!opts.force,
          });
          await mergeLogEntry(projectRoot, nextManifest.version, item);
          readmeApplySuccesses += 1;
          console.log(`asm: ${rowVerb} readme for target "${target}".`);
          bumpSummary(
            s,
            "readme",
            readmeDestSkipped ? "skipped_readme_dest" : "installed",
          );
        } catch (e) {
          if (manifestWritten && readmeApplySuccesses === 0) {
            await writeManifest(projectRoot, manifestBefore);
          }
          const msg = e instanceof Error ? e.message : String(e);
          console.error(
            `asm: skipped — readme for target "${target}": target layout or install step failed (${msg})`,
          );
          bumpSummary(s, "readme", "skipped_target_error");
        }
      }

      printSummary(s);
      return;
    }

    let name = opts.name?.trim();
    if (!name) {
      if (!rl) throw new Error("--name is required in non-interactive mode");
      name = await promptName(rl);
    }

    let source = opts.source?.trim();
    let pkg = opts.package?.trim();

    if (kind === "mcp") {
      // Check for duplicates first
      let allDup = true;
      for (const target of targets) {
        const log = await readAiLogfile(projectRoot);
        if (!findLogEntryForTarget(log.items, "mcp", name!, target)) {
          allDup = false;
          break;
        }
      }

      // Dry-run mode for MCP
      if (dryRun) {
        const mcpExists = settingExists(manifest, "mcp", name);
        if (allDup && !opts.force) {
          printAddDryRun("mcp", name, targets, "skip", "already installed for all targets");
        } else {
          printAddDryRun("mcp", name, targets, mcpExists ? "update" : "add");
        }
        return;
      }

      if (!opts.force && allDup) {
        const s = createSummaryState();
        bumpSummary(s, "mcp", "skipped_duplicate");
        printSummary(s);
        return;
      }

      let config: McpServerConfig;
      const url = opts.url?.trim();
      const mcpJson = opts.mcpConfig?.trim();
      if (url && mcpJson) {
        throw new Error("Use either --url or --mcp-config, not both");
      }
      if (url) {
        config = { url };
      } else if (mcpJson) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(mcpJson);
        } catch (e) {
          throw new Error(`Invalid JSON for --mcp-config: ${e instanceof Error ? e.message : e}`, {
            cause: e,
          });
        }
        config = parseMcpsObject({ [name]: parsed }, "--mcp-config")[name];
      } else if (rl) {
        const u = (await rl.question("MCP server URL (or leave empty for JSON config): ")).trim();
        if (u) {
          config = { url: u };
        } else {
          const raw = await rl.question("MCP config JSON object: ");
          let parsed: unknown;
          try {
            parsed = JSON.parse(raw.trim());
          } catch (e) {
            throw new Error(`Invalid JSON: ${e instanceof Error ? e.message : e}`, { cause: e });
          }
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("MCP config must be a JSON object");
          }
          config = parsed as McpServerConfig;
        }
      } else {
        throw new Error("For --mcp, provide --url or --mcp-config (JSON) in non-interactive mode");
      }

      const mcpExists = settingExists(manifest, "mcp", name);
      const nextManifest = mcpExists
        ? { ...manifest, mcps: { ...(manifest.mcps ?? {}), [name]: config } }
        : appendMcp(manifest, name, config);
      const dup = collectDuplicates(nextManifest);
      if (dup) throw new Error(dup);

      const manifestBefore = cloneManifest(manifest);
      const s = createSummaryState();
      const now = new Date().toISOString();
      const mcpVerb = mcpExists ? "Updated" : "Added";
      let manifestWritten = false;
      let mcpApplySuccesses = 0;

      for (const target of targets) {
        const log = await readAiLogfile(projectRoot);
        const logDup = findLogEntryForTarget(log.items, "mcp", name, target) !== undefined;
        const mcpAction = await resolveLogDuplicate(logDup, opts, rl, "mcp", name, target);
        if (mcpAction === "skip") {
          bumpSummary(s, "mcp", "skipped_duplicate");
          continue;
        }

        if (!manifestWritten) {
          await writeManifest(projectRoot, nextManifest);
          manifestWritten = true;
        }

        try {
          const item = await applyMcpEntry(projectRoot, target, name, config, now);
          await mergeLogEntry(projectRoot, nextManifest.version, item);
          mcpApplySuccesses += 1;
          console.log(`asm: ${mcpVerb} MCP "${name}" for target "${target}".`);
          bumpSummary(s, "mcp", "installed");
        } catch (e) {
          if (manifestWritten && mcpApplySuccesses === 0) {
            await writeManifest(projectRoot, manifestBefore);
          }
          const msg = e instanceof Error ? e.message : String(e);
          console.error(
            `asm: skipped — ${duplicateLabel("mcp", name)} for target "${target}": ${msg}`,
          );
          bumpSummary(s, "mcp", "skipped_target_error");
        }
      }

      printSummary(s);
      return;
    }

    if (kind === "skill") {
      if (opts.url || opts.mcpConfig) {
        throw new Error("--url and --mcp-config apply only with --mcp");
      }
      if (!source && !pkg) {
        if (!rl) {
          throw new Error("Provide --source or --package in non-interactive mode");
        }
        const sr = await promptSourceOrPackage(rl);
        source = sr.source?.trim();
        pkg = sr.package?.trim();
      }
      if (source && pkg) {
        throw new Error("Use either --source or --package, not both");
      }
      if (!source && !pkg) {
        throw new Error("Provide a source path/URL or npm package name (--package)");
      }
    } else {
      if (pkg) {
        throw new Error("--package applies only to skills (-s / --skill)");
      }
      if (!source) {
        if (opts.url || opts.mcpConfig) {
          throw new Error("--url and --mcp-config apply only with --mcp");
        }
        if (!rl) {
          throw new Error("Provide --source in non-interactive mode");
        }
        source = await promptSource(rl);
      }
    }

    const setting: AiSetting =
      kind === "skill"
        ? source
          ? { name, source }
          : { name, package: pkg! }
        : { name, source: source! };

    const exists = settingExists(manifest, kind, name);

    // Dry-run mode for array-backed kinds
    if (dryRun) {
      const log = await readAiLogfile(projectRoot);
      const allDup = targets.every(
        (t) => findLogEntryForTarget(log.items, kind, name, t) !== undefined,
      );
      if (allDup && !opts.force) {
        printAddDryRun(kind, name, targets, "skip", "already installed for all targets");
      } else {
        printAddDryRun(kind, name, targets, exists ? "update" : "add");
      }
      return;
    }

    const nextManifest = exists
      ? replaceSetting(manifest, kind, setting)
      : appendSetting(manifest, kind, setting);
    const dup = collectDuplicates(nextManifest);
    if (dup) throw new Error(dup);

    const manifestBefore = cloneManifest(manifest);
    const s = createSummaryState();
    const now = new Date().toISOString();
    const rowVerb = exists ? "Updated" : "Added";
    let manifestWritten = false;
    let rowApplySuccesses = 0;

    for (const target of targets) {
      const log = await readAiLogfile(projectRoot);
      const logDup = findLogEntryForTarget(log.items, kind, name, target) !== undefined;
      const rowAction = await resolveLogDuplicate(logDup, opts, rl, kind, name, target);
      if (rowAction === "skip") {
        bumpSummary(s, kind, "skipped_duplicate");
        continue;
      }

      if (!manifestWritten) {
        await writeManifest(projectRoot, nextManifest);
        manifestWritten = true;
      }

      try {
        let item;
        if (setting.source) {
          item = await applySourceSetting({
            projectRoot,
            target,
            kind,
            name: setting.name,
            source: setting.source,
            installedAt: now,
          });
        } else {
          item = await applyPackageSkillSetting({
            projectRoot,
            target,
            name: setting.name,
            package: setting.package!,
            installedAt: now,
          });
        }
        await mergeLogEntry(projectRoot, nextManifest.version, item);
        rowApplySuccesses += 1;
        console.log(`asm: ${rowVerb} ${kind} "${name}" for target "${target}".`);
        bumpSummary(s, kind, "installed");
      } catch (e) {
        if (manifestWritten && rowApplySuccesses === 0) {
          await writeManifest(projectRoot, manifestBefore);
        }
        const msg = e instanceof Error ? e.message : String(e);
        console.error(
          `asm: skipped — ${kind} "${name}" for target "${target}": target layout or install step failed (${msg})`,
        );
        bumpSummary(s, kind, "skipped_target_error");
      }
    }

    printSummary(s);
  } finally {
    rl?.close();
  }
}
