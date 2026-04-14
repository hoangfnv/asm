import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { describe, it, expect } from "vitest";

function cliJs(): string {
  return path.join(process.cwd(), "dist", "cli.js");
}

describe("asm init (command)", () => {
  it("creates ai.json with version from package.json", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-init-cmd-"));
    try {
      const r = spawnSync(process.execPath, [cliJs(), "init"], {
        cwd: dir,
        encoding: "utf8",
      });
      expect(r.status, r.stderr || r.stdout).toBe(0);

      const raw = fs.readFileSync(path.join(dir, "ai.json"), "utf8");
      const m = JSON.parse(raw) as {
        version: string;
        readme?: string;
        agents: unknown[];
        mcps: object;
      };
      const pkg = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8"),
      ) as { version?: string };
      expect(m.version).toBe(pkg.version ?? "0.0.0");
      expect(m.readme).toBe("");
      expect(m.agents).toEqual([]);
      expect(m.mcps).toEqual({});
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
