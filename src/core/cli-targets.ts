import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { SUPPORTED_TARGET_IDS } from "./supported-targets.js";

const KNOWN = new Set<string>(SUPPORTED_TARGET_IDS);

/** Commander `collect` callback: repeat `-t` and allow comma-separated ids per flag. */
export function collectTargetOption(value: string, previous: string[]): string[] {
  const parts = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return previous.concat(parts);
}

/** First occurrence wins; keeps order. */
export function dedupeTargets(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function assertKnownTargets(ids: string[]): void {
  for (const id of ids) {
    if (!KNOWN.has(id)) {
      throw new Error(
        `Unknown target "${id}". Only ${[...KNOWN].join(", ")} ${KNOWN.size === 1 ? "is" : "are"} supported in this version.`,
      );
    }
  }
}

/**
 * Interactive target selection (TTY). Lists supported targets; empty input means all.
 */
export async function promptForTargets(): Promise<string[]> {
  const rl = readline.createInterface({ input, output });
  try {
    const lines = SUPPORTED_TARGET_IDS.map((id, i) => `  ${i + 1}) ${id}`).join("\n");
    output.write(
      `Select target(s) — comma-separated numbers or ids (default: all):\n${lines}\n> `,
    );
    const raw = (await rl.question("")).trim();
    if (!raw) {
      return [...SUPPORTED_TARGET_IDS];
    }
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const chosen = new Set<string>();
    for (const p of parts) {
      const n = Number.parseInt(p, 10);
      if (
        !Number.isNaN(n) &&
        n >= 1 &&
        n <= SUPPORTED_TARGET_IDS.length &&
        !/^[a-z]/i.test(p)
      ) {
        chosen.add(SUPPORTED_TARGET_IDS[n - 1]!);
      } else if (KNOWN.has(p)) {
        chosen.add(p);
      } else {
        throw new Error(`Unknown target "${p}". Supported: ${[...KNOWN].join(", ")}`);
      }
    }
    return [...chosen];
  } finally {
    rl.close();
  }
}

/**
 * Normalize CLI `--target` values: split, dedupe, validate. Empty → prompt if TTY, else throw.
 */
export async function resolveTargetsForCli(raw: string[] | undefined): Promise<string[]> {
  const flat = dedupeTargets(raw ?? []);
  if (flat.length > 0) {
    assertKnownTargets(flat);
    return flat;
  }
  if (input.isTTY && output.isTTY) {
    const picked = await promptForTargets();
    assertKnownTargets(picked);
    return dedupeTargets(picked);
  }
  throw new Error('Specify at least one target: -t, --target <id> (repeat or comma-separated, e.g. -t cursor -t vscode)');
}
