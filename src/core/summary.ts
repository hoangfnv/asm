import type { SettingKind } from "./types.js";

export type ItemOutcome =
  | "installed"
  | "skipped_duplicate"
  | "skipped_target_error"
  | "skipped_readme_dest";

export type KindCounts = {
  installed: number;
  skipped_duplicate: number;
  skipped_target_error: number;
  skipped_readme_dest: number;
};

/** Mutable map: kind → counts (only kinds that had any activity need appear when printing). */
export type SummaryState = Map<SettingKind, KindCounts>;

export function createSummaryState(): SummaryState {
  return new Map();
}

function ensureKind(state: SummaryState, kind: SettingKind): KindCounts {
  let c = state.get(kind);
  if (!c) {
    c = {
      installed: 0,
      skipped_duplicate: 0,
      skipped_target_error: 0,
      skipped_readme_dest: 0,
    };
    state.set(kind, c);
  }
  return c;
}

export function bumpSummary(
  state: SummaryState,
  kind: SettingKind,
  outcome: ItemOutcome,
): void {
  const c = ensureKind(state, kind);
  if (outcome === "installed") c.installed += 1;
  else if (outcome === "skipped_duplicate") c.skipped_duplicate += 1;
  else if (outcome === "skipped_readme_dest") c.skipped_readme_dest += 1;
  else c.skipped_target_error += 1;
}

const KIND_ORDER: SettingKind[] = [
  "readme",
  "agent",
  "skill",
  "rule",
  "command",
  "mcp",
  "workflow",
];

/** One string per kind that had activity (for multi-line CLI output). */
export function formatSummaryLines(state: SummaryState): string[] {
  const lines: string[] = [];
  for (const kind of KIND_ORDER) {
    const c = state.get(kind);
    if (!c) continue;
    const total =
      c.installed +
      c.skipped_duplicate +
      c.skipped_target_error +
      c.skipped_readme_dest;
    if (total === 0) continue;
    const bits: string[] = [];
    if (c.installed) bits.push(`installed ${c.installed}`);
    if (c.skipped_duplicate) bits.push(`skipped (duplicate) ${c.skipped_duplicate}`);
    if (c.skipped_target_error) bits.push(`skipped (target error) ${c.skipped_target_error}`);
    if (c.skipped_readme_dest) {
      bits.push(`skipped (readme target file exists) ${c.skipped_readme_dest}`);
    }
    lines.push(`${kind}: ${bits.join(", ")}`);
  }
  return lines;
}

/** Prints `asm: summary:` then one `asm:   <kind>: …` line per kind. */
export function printSummary(state: SummaryState): void {
  const lines = formatSummaryLines(state);
  if (lines.length === 0) return;
  console.log("asm: summary:");
  for (const line of lines) {
    console.log(`asm:   ${line}`);
  }
}

/** Add all counts from `delta` into `into` (for multi-target runs). */
export function mergeSummaryState(into: SummaryState, delta: SummaryState): void {
  for (const [kind, counts] of delta) {
    const c = ensureKind(into, kind);
    c.installed += counts.installed;
    c.skipped_duplicate += counts.skipped_duplicate;
    c.skipped_target_error += counts.skipped_target_error;
    c.skipped_readme_dest += counts.skipped_readme_dest;
  }
}
