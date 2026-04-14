import fs from "node:fs/promises";
import { asmPackageVersion } from "../../core/pkg-version.js";
import { manifestPath, writeManifest } from "../../core/manifest.js";
import type { AiManifest } from "../../core/types.js";

export interface InitOptions {
  projectRoot: string;
  /** Overwrite an existing `ai.json`. */
  force?: boolean;
}

/** Minimal manifest: version, **`readme`:** **`""`**, empty five arrays, empty `mcps`. */
export function scaffoldManifest(manifestVersion: string): AiManifest {
  const v = manifestVersion.trim();
  if (!v) {
    throw new Error('ai.json "version" must be a non-empty string');
  }
  return {
    version: v,
    readme: "",
    agents: [],
    skills: [],
    rules: [],
    commands: [],
    workflows: [],
    mcps: {},
  };
}

export async function init(opts: InitOptions): Promise<void> {
  const p = manifestPath(opts.projectRoot);
  let exists = false;
  try {
    await fs.access(p);
    exists = true;
  } catch (e) {
    const code =
      e && typeof e === "object" && "code" in e ? (e as NodeJS.ErrnoException).code : undefined;
    if (code !== "ENOENT") {
      throw e;
    }
  }
  if (exists && !opts.force) {
    throw new Error(`ai.json already exists at ${p} (use --force to overwrite)`);
  }
  await writeManifest(opts.projectRoot, scaffoldManifest(asmPackageVersion()));
}
