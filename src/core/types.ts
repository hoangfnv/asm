export type SettingKind =
  | "readme"
  | "agent"
  | "skill"
  | "rule"
  | "command"
  | "mcp"
  | "workflow";

/** Array-based kinds in ai.json (each item has `name` + `source`; skills may use `package` instead of `source`). */
export const MANIFEST_ARRAY_KEYS: {
  key: "agents" | "skills" | "rules" | "commands" | "workflows";
  kind: SettingKind;
}[] = [
  { key: "agents", kind: "agent" },
  { key: "skills", kind: "skill" },
  { key: "rules", kind: "rule" },
  { key: "commands", kind: "command" },
  { key: "workflows", kind: "workflow" },
];

export interface AiSetting {
  name: string;
  /**
   * Relative path or URL to `.md` / `.mdc`. Required for all kinds except when **`skills`** uses **`package`** instead.
   */
  source?: string;
  /**
   * **Skills only:** npm package name — `npx skills add <package>` / `npx skills remove <package>`.
   * Mutually exclusive with `source`.
   */
  package?: string;
}

/** MCP server config: `url` and/or `command` + `args`, etc. */
export type McpServerConfig = Record<string, unknown>;

export interface AiManifest {
  version: string;
  /**
   * Repo-relative path or URL to markdown for the project agent readme. Use **`""`** when unset (e.g. after **`asm init`**).
   * **`asm install`** only processes **`readme`** when non-empty after trim. Materializes to `ai_source/readme/readme.md` and, for Cursor, symlinks repo-root `AGENTS.md` to it (or copies if symlinks fail).
   */
  readme?: string;
  agents?: AiSetting[];
  skills?: AiSetting[];
  rules?: AiSetting[];
  commands?: AiSetting[];
  /**
   * Map of MCP server id → config object (merged into target MCP config by the adapter).
   */
  mcps?: Record<string, McpServerConfig>;
  workflows?: AiSetting[];
}

export interface LogItem {
  kind: SettingKind;
  name: string;
  target: string[];
  installedAt: string;
  /**
   * Repo-relative path to the canonical file under `ai_source/` after install
   * (not the manifest `source` field).
   */
  source?: string;
  /** **Skills:** manifest `package` when installed via `npx skills add`. */
  package?: string;
}

export interface AiLogfile {
  version: string;
  items: LogItem[];
}

export interface ResolvedSetting {
  kind: SettingKind;
  setting: AiSetting;
  /** Absolute path to canonical file under ai_source */
  canonicalPath: string;
  body: string;
}
