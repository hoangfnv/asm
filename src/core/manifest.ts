import fs from "node:fs/promises";
import path from "node:path";
import type { AiManifest, AiSetting, McpServerConfig, SettingKind } from "./types.js";
import { MANIFEST_ARRAY_KEYS } from "./types.js";

const MANIFEST_PATH = "ai.json";

export function manifestPath(projectRoot: string): string {
  return path.join(projectRoot, MANIFEST_PATH);
}

export async function readManifest(projectRoot: string): Promise<AiManifest> {
  const p = manifestPath(projectRoot);
  let raw: string;
  try {
    raw = await fs.readFile(p, "utf8");
  } catch (e) {
    const code =
      e && typeof e === "object" && "code" in e ? (e as NodeJS.ErrnoException).code : undefined;
    if (code === "ENOENT") {
      throw new Error(`Missing ai.json (${p}). Create one with \`asm init\` or add a manifest by hand.`, {
        cause: e,
      });
    }
    throw e;
  }
  const data = JSON.parse(raw) as unknown;
  if (!data || typeof data !== "object") throw new Error("ai.json must be an object");
  const m = data as Record<string, unknown>;
  if (typeof m.version !== "string" || !m.version.trim()) {
    throw new Error('ai.json requires string field "version"');
  }
  const out: Record<string, unknown> = { version: m.version.trim() };

  if (m.readme !== undefined) {
    if (typeof m.readme !== "string") {
      throw new Error('ai.json "readme" must be a string when set');
    }
    out.readme = m.readme.trim();
  }

  for (const { key } of MANIFEST_ARRAY_KEYS) {
    const v = m[key as string];
    if (v === undefined) continue;
    if (!Array.isArray(v)) throw new Error(`ai.json "${String(key)}" must be an array`);
    const kind = MANIFEST_ARRAY_KEYS.find((e) => e.key === key)!.kind;
    out[key as string] = v.map((item, i) => parseSetting(item, kind, `${String(key)}[${i}]`));
  }

  if (m.mcps !== undefined) {
    out.mcps = parseMcpsObject(m.mcps, "ai.json mcps");
  }

  return out as unknown as AiManifest;
}

export function parseMcpsObject(raw: unknown, ctx: string): Record<string, McpServerConfig> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`${ctx} must be a non-array object (mcpName -> config object)`);
  }
  const o = raw as Record<string, unknown>;
  const out: Record<string, McpServerConfig> = {};
  for (const [name, cfg] of Object.entries(o)) {
    const id = name.trim();
    if (!id) throw new Error(`${ctx} has an empty MCP name key`);
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) {
      throw new Error(`${ctx}[${JSON.stringify(name)}] must be an object`);
    }
    out[name] = cfg as McpServerConfig;
  }
  return out;
}

function parseSetting(raw: unknown, kind: SettingKind, ctx: string): AiSetting {
  if (!raw || typeof raw !== "object") throw new Error(`${ctx} must be an object`);
  const o = raw as Record<string, unknown>;
  if (typeof o.name !== "string" || !o.name.trim()) {
    throw new Error(`${ctx} requires string "name"`);
  }
  if (o.source !== undefined && typeof o.source !== "string") {
    throw new Error(`${ctx} "source" must be a string`);
  }
  if (o.package !== undefined && typeof o.package !== "string") {
    throw new Error(`${ctx} "package" must be a string`);
  }
  const name = o.name.trim();
  const source = typeof o.source === "string" ? o.source.trim() : "";
  const pkg = typeof o.package === "string" ? o.package.trim() : "";

  if (kind === "skill") {
    if (pkg && source) {
      throw new Error(`${ctx}: use either "source" or "package", not both`);
    }
    if (!pkg && !source) {
      throw new Error(`${ctx} requires "source" or "package"`);
    }
    if (pkg) {
      return { name, package: pkg };
    }
    return { name, source };
  }

  if (pkg) {
    throw new Error(`${ctx}: "package" is only valid for skills`);
  }
  if (!source) {
    throw new Error(`${ctx} requires "source"`);
  }
  return { name, source };
}

export function collectDuplicates(manifest: AiManifest): string | null {
  const seen = new Set<string>();
  for (const { key, kind } of MANIFEST_ARRAY_KEYS) {
    const arr = manifest[key] as AiSetting[] | undefined;
    if (!arr) continue;
    for (const t of arr) {
      const k = `${kind}:${t.name}`;
      if (seen.has(k)) return `Duplicate ${kind} name "${t.name}"`;
      seen.add(k);
    }
  }
  return null;
}

/** Serialize manifest to `ai.json` (stable key order: version, readme, array kinds, mcps). */
export async function writeManifest(projectRoot: string, manifest: AiManifest): Promise<void> {
  const out: Record<string, unknown> = { version: manifest.version };
  if (manifest.readme !== undefined) {
    out.readme = manifest.readme;
  }
  for (const { key } of MANIFEST_ARRAY_KEYS) {
    const arr = manifest[key];
    if (arr !== undefined) {
      out[key] = arr;
    }
  }
  if (manifest.mcps !== undefined) {
    out.mcps = manifest.mcps;
  }
  const p = manifestPath(projectRoot);
  await fs.writeFile(p, `${JSON.stringify(out, null, 2)}\n`, "utf8");
}
