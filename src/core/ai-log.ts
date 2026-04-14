import fs from "node:fs/promises";
import path from "node:path";
import type { AiLogfile, LogItem, SettingKind } from "./types.js";

/** Same logical install for this target: kind + name + target list includes `targetId`. */
export function findLogEntryForTarget(
  items: LogItem[],
  kind: SettingKind,
  name: string,
  targetId: string,
): LogItem | undefined {
  return items.find(
    (i) => i.kind === kind && i.name === name && i.target.includes(targetId),
  );
}

/** True when replacing `b` should drop `a` (same kind + name + overlapping target ids). */
export function logItemsConflictForMerge(a: LogItem, b: LogItem): boolean {
  return (
    a.kind === b.kind &&
    a.name === b.name &&
    a.target.some((t) => b.target.includes(t))
  );
}

export async function readAiLogfile(projectRoot: string): Promise<AiLogfile> {
  const logPath = path.join(projectRoot, "ai-log.json");
  try {
    const raw = await fs.readFile(logPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      Array.isArray((parsed as AiLogfile).items)
    ) {
      const p = parsed as AiLogfile;
      return {
        version: typeof p.version === "string" ? p.version : "0.0.0",
        items: p.items,
      };
    }
  } catch {
    // missing or invalid — start fresh
  }
  return { version: "0.0.0", items: [] };
}

export async function mergeLogEntry(
  projectRoot: string,
  manifestVersion: string,
  newItem: LogItem,
): Promise<void> {
  let log: AiLogfile = {
    version: manifestVersion,
    items: [],
  };
  const logPath = path.join(projectRoot, "ai-log.json");
  try {
    const raw = await fs.readFile(logPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      Array.isArray((parsed as AiLogfile).items)
    ) {
      const p = parsed as AiLogfile;
      log = {
        version: manifestVersion,
        items: p.items,
      };
    }
  } catch {
    // missing or invalid — start fresh
  }

  const items = log.items.filter((i) => !logItemsConflictForMerge(i, newItem));
  items.push(newItem);
  log.items = items;

  await fs.writeFile(logPath, `${JSON.stringify(log, null, 2)}\n`, "utf8");
}

export async function writeAiLogfile(projectRoot: string, log: AiLogfile): Promise<void> {
  const logPath = path.join(projectRoot, "ai-log.json");
  await fs.writeFile(logPath, `${JSON.stringify(log, null, 2)}\n`, "utf8");
}
