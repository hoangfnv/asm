import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

/** Default HTTP timeout in milliseconds */
const DEFAULT_HTTP_TIMEOUT_MS = 30_000;

export interface FetchedSource {
  body: string;
  /** e.g. `.md` or `.mdc` */
  ext: string;
}

export interface FetchSourceOptions {
  /** HTTP timeout in milliseconds (default: 30000) */
  timeoutMs?: number;
}

function extFromPath(p: string): string {
  const e = path.extname(p.split("?")[0] ?? "").toLowerCase();
  if (e === ".md" || e === ".mdc") return e;
  return ".md";
}

export async function fetchSource(
  projectRoot: string,
  source: string,
  options: FetchSourceOptions = {},
): Promise<FetchedSource> {
  const trimmed = source.trim();
  const timeoutMs = options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(trimmed, {
        signal: controller.signal,
        headers: {
          "User-Agent": "asm-cli",
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${trimmed}`);
      }
      const body = await res.text();
      const urlPath = new URL(trimmed).pathname;
      return { body, ext: extFromPath(urlPath) };
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        throw new Error(`Request timed out after ${timeoutMs}ms: ${trimmed}`, { cause: e });
      }
      throw e;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  const abs = path.resolve(projectRoot, trimmed);
  const body = await fs.readFile(abs, "utf8");
  return { body, ext: extFromPath(abs) };
}

/**
 * Validate npm package name format.
 * Allows scoped packages (@scope/name) and regular packages.
 */
function isValidPackageName(name: string): boolean {
  // npm package name rules (simplified but covers most cases)
  // - Can be scoped: @scope/package-name
  // - Cannot contain shell metacharacters
  // - Must start with alphanumeric or @
  const npmPackagePattern = /^(@[\w.-]+\/)?[\w.-]+$/;
  return npmPackagePattern.test(name) && !/[|;&$`<>(){}[\]!#~*?\\'"\s]/.test(name);
}

/** Track active child processes for cleanup on signal */
const activeProcesses = new Set<ChildProcess>();

export function getActiveProcesses(): Set<ChildProcess> {
  return activeProcesses;
}

/**
 * Run a command with explicit args (no shell interpolation for security).
 * Stdio is inherited so prompts work.
 */
function runCommand(
  command: string,
  args: string[],
  cwd: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit",
      env: process.env,
    });

    activeProcesses.add(child);

    child.on("error", (err) => {
      activeProcesses.delete(child);
      reject(err);
    });

    child.on("close", (code, signal) => {
      activeProcesses.delete(child);
      if (code === 0) {
        resolve();
      } else {
        const sig = signal ? ` (signal ${signal})` : "";
        reject(new Error(`command exited with code ${code ?? "null"}${sig}`));
      }
    });
  });
}

/**
 * `npx skills add <package>` / `npx skills remove <package>` (stdio inherited).
 * Uses explicit args array to prevent shell injection.
 */
export function runNpxSkills(
  projectRoot: string,
  action: "add" | "remove",
  packageName: string,
): Promise<void> {
  const p = packageName.trim();
  if (!p) throw new Error("package is empty");

  if (!isValidPackageName(p)) {
    throw new Error(
      `Invalid package name: "${p}". Package names must follow npm naming conventions.`,
    );
  }

  return runCommand("npx", ["skills", action, p], projectRoot);
}
