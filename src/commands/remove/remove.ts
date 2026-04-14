import fs from "node:fs/promises";
import path from "node:path";
import {
  removeCursorLayout,
  removeMcpServerFromCursor,
} from "../../adapters/cursor/index.js";
import { runNpxSkills } from "../../core/fetch-source.js";
import { readAiLogfile, writeAiLogfile } from "../../core/ai-log.js";
import { collectDuplicates, readManifest, writeManifest } from "../../core/manifest.js";
import { sanitizeName } from "../../core/sanitize-name.js";
import { README_LOG_NAME } from "../install/install.js";
import type { AiLogfile, AiManifest, AiSetting, LogItem, SettingKind } from "../../core/types.js";

export type RemoveKind = "readme" | "agent" | "skill" | "rule" | "command" | "workflow" | "mcp";

export interface RemoveOptions {
  projectRoot: string;
  /**
   * Remove only these adapter ids from log + layout. Omit to affect every target id
   * recorded in ai-log for this kind + name.
   */
  targets?: string[];
  kind: RemoveKind;
  name: string;
}

function manifestArrayKey(kind: Exclude<RemoveKind, "mcp" | "readme">): keyof AiManifest {
  const map: Record<Exclude<RemoveKind, "mcp" | "readme">, keyof AiManifest> = {
    agent: "agents",
    skill: "skills",
    rule: "rules",
    command: "commands",
    workflow: "workflows",
  };
  return map[kind];
}

function settingInManifest(manifest: AiManifest, kind: RemoveKind, name: string): boolean {
  if (kind === "readme") {
    return name === README_LOG_NAME && !!manifest.readme?.trim();
  }
  if (kind === "mcp") {
    return manifest.mcps !== undefined && name in manifest.mcps;
  }
  const key = manifestArrayKey(kind);
  const list = manifest[key] as AiSetting[] | undefined;
  return (list ?? []).some((t) => t.name === name);
}

function getArraySetting(
  manifest: AiManifest,
  kind: Exclude<RemoveKind, "mcp" | "readme">,
  name: string,
): AiSetting | undefined {
  const key = manifestArrayKey(kind);
  return (manifest[key] as AiSetting[] | undefined)?.find((t) => t.name === name);
}

function logItemsForKindName(
  items: LogItem[],
  kind: SettingKind,
  name: string,
): LogItem[] {
  return items.filter((i) => i.kind === kind && i.name === name);
}

function distinctTargetsFor(items: LogItem[]): string[] {
  const s = new Set<string>();
  for (const i of items) {
    for (const t of i.target) s.add(t);
  }
  return [...s].sort();
}

function stripTargetsFromItems(
  items: LogItem[],
  kind: SettingKind,
  name: string,
  strip: Set<string>,
): LogItem[] {
  const out: LogItem[] = [];
  for (const item of items) {
    if (item.kind !== kind || item.name !== name) {
      out.push(item);
      continue;
    }
    const next = item.target.filter((t) => !strip.has(t));
    if (next.length === 0) continue;
    out.push({ ...item, target: next });
  }
  return out;
}

function anyLogLeft(items: LogItem[], kind: SettingKind, name: string): boolean {
  return items.some((i) => i.kind === kind && i.name === name);
}

function removeFromManifest(manifest: AiManifest, kind: RemoveKind, name: string): AiManifest {
  if (kind === "readme") {
    if (name !== README_LOG_NAME) return manifest;
    const { readme: _r, ...rest } = manifest;
    return rest as AiManifest;
  }
  if (kind === "mcp") {
    const mcps = { ...(manifest.mcps ?? {}) };
    delete mcps[name];
    if (Object.keys(mcps).length === 0) {
      const { mcps: _m, ...rest } = manifest;
      return rest as AiManifest;
    }
    return { ...manifest, mcps };
  }
  const key = manifestArrayKey(kind);
  const list = (manifest[key] as AiSetting[] | undefined) ?? [];
  const nextList = list.filter((t) => t.name !== name);
  return { ...manifest, [key]: nextList };
}

async function applyAdapterRemove(
  projectRoot: string,
  kind: RemoveKind,
  name: string,
  setting: AiSetting | undefined,
): Promise<void> {
  if (kind === "readme") {
    await removeCursorLayout(projectRoot, "readme", name);
    return;
  }
  if (kind === "mcp") {
    await removeMcpServerFromCursor(projectRoot, name);
    return;
  }
  if (kind === "skill" && setting?.package) {
    await runNpxSkills(projectRoot, "remove", setting.package);
    return;
  }
  const safe = sanitizeName(name);
  await removeCursorLayout(projectRoot, kind, safe);
}

export async function remove(opts: RemoveOptions): Promise<void> {
  const { projectRoot, kind, name } = opts;
  const explicitTargets = (opts.targets ?? [])
    .map((t) => t.trim())
    .filter(Boolean);

  const manifest = await readManifest(projectRoot);
  if (!settingInManifest(manifest, kind, name)) {
    if (kind === "readme") {
      throw new Error("asm: no readme in ai.json.");
    }
    const label = kind === "mcp" ? `MCP server "${name}"` : `${kind} "${name}"`;
    throw new Error(`asm: no ${label} in ai.json.`);
  }

  const setting: AiSetting | undefined =
    kind === "mcp"
      ? undefined
      : kind === "readme"
        ? manifest.readme
          ? { name: README_LOG_NAME, source: manifest.readme }
          : undefined
        : getArraySetting(manifest, kind, name);

  const log = await readAiLogfile(projectRoot);
  const matching = logItemsForKindName(log.items, kind, name);

  let targetsToRemove: string[];
  if (explicitTargets.length > 0) {
    targetsToRemove = [...new Set(explicitTargets)];
    for (const t of targetsToRemove) {
      if (t !== "cursor") {
        throw new Error(`Unknown target "${t}". Only "cursor" is supported in this version.`);
      }
    }
    for (const t of targetsToRemove) {
      const has = matching.some((i) => i.target.includes(t));
      if (!has) {
        throw new Error(
          `asm: no ai-log entry for ${kind === "mcp" ? "mcp" : kind} "${name}" with target "${t}".`,
        );
      }
    }
  } else {
    targetsToRemove = distinctTargetsFor(matching);
    if (targetsToRemove.length === 0) {
      throw new Error(
        `asm: "${name}" is not recorded in ai-log for any target — nothing to remove from adapters.`,
      );
    }
  }

  for (const t of targetsToRemove) {
    if (t !== "cursor") {
      throw new Error(`Unknown target "${t}" in ai-log. Only "cursor" is supported in this version.`);
    }
    await applyAdapterRemove(projectRoot, kind, name, setting);
  }

  const strip = new Set(targetsToRemove);
  const nextItems = stripTargetsFromItems(log.items, kind, name, strip);
  const manifestRowGone = !anyLogLeft(nextItems, kind, name);

  let nextManifest = manifest;
  if (manifestRowGone) {
    nextManifest = removeFromManifest(manifest, kind, name);
    const dup = collectDuplicates(nextManifest);
    if (dup) throw new Error(dup);

    if (kind !== "mcp" && setting?.source) {
      const sourceRel = matching.find((i) => i.source)?.source;
      if (sourceRel) {
        const abs = path.join(projectRoot, sourceRel);
        try {
          await fs.rm(abs, { force: true });
        } catch {
          // best-effort
        }
      }
    }
  }

  const nextLog: AiLogfile = {
    version: nextManifest.version,
    items: nextItems,
  };

  await writeManifest(projectRoot, nextManifest);
  await writeAiLogfile(projectRoot, nextLog);

  const tgtLabel =
    targetsToRemove.length === 1 ? `target "${targetsToRemove[0]}"` : `targets ${targetsToRemove.join(", ")}`;
  console.log(`asm: removed ${kind} "${name}" from ${tgtLabel}.`);
}
