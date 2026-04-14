import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, it, expect } from "vitest";

function cliJs(): string {
  return path.join(process.cwd(), "dist", "cli.js");
}

function runRemove(cwd: string, args: string[]) {
  return spawnSync(process.execPath, [cliJs(), "remove", ...args], {
    cwd,
    encoding: "utf8",
  });
}

function errOut(r: { stderr?: string | Buffer; stdout?: string | Buffer }): string {
  const e = r.stderr;
  const o = r.stdout;
  return `${e != null ? String(e) : ""}${o != null ? String(o) : ""}`;
}

describe("asm remove (command)", () => {
  beforeEach(() => {
    process.env.ASM_TEST_LAYOUT_CURSOR = "asm-cursor-layout";
  });
  afterEach(() => {
    delete process.env.ASM_TEST_LAYOUT_CURSOR;
  });

  it("removes a source-backed skill from manifest, log, ai_source, and target layout", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-remove-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "s.md"), "# S\n", "utf8");

      const add = spawnSync(
        process.execPath,
        [cliJs(), "add", "-t", "cursor", "-s", "-n", "rm-skill", "--source", "s.md"],
        { cwd: dir, encoding: "utf8" },
      );
      expect(add.status, add.stderr || add.stdout).toBe(0);

      const canon = path.join(dir, "ai_source", "skills", "rm-skill.md");
      expect(fs.existsSync(canon)).toBe(true);

      const r = runRemove(dir, ["-s", "-n", "rm-skill", "-t", "cursor"]);
      expect(r.status, errOut(r)).toBe(0);
      expect(errOut(r)).toMatch(/removed skill "rm-skill"/);

      const m = JSON.parse(fs.readFileSync(path.join(dir, "ai.json"), "utf8")) as { skills?: unknown[] };
      expect(m.skills ?? []).toEqual([]);

      expect(fs.existsSync(canon)).toBe(false);

      const log = JSON.parse(fs.readFileSync(path.join(dir, "ai-log.json"), "utf8")) as {
        items: unknown[];
      };
      expect(log.items.length).toBe(0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when name is not in ai.json", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-remove-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
        "utf8",
      );

      const r = runRemove(dir, ["-s", "-n", "missing", "-t", "cursor"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/no .* in ai\.json/i);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when --target is not in ai-log", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-remove-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify(
          {
            version: "1.0.0",
            skills: [{ name: "orphan", source: "s.md" }],
          },
          null,
          2,
        ),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "s.md"), "#\n", "utf8");

      const r = runRemove(dir, ["-s", "-n", "orphan", "-t", "cursor"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/no ai-log entry/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero for unknown --target id", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-remove-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [{ name: "x", source: "s.md" }] }, null, 2),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "s.md"), "#\n", "utf8");

      const r = runRemove(dir, ["-s", "-n", "x", "-t", "nope"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/Unknown target/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when zero or multiple kind flags are passed", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-remove-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
        "utf8",
      );

      const r0 = runRemove(dir, ["-n", "x"]);
      expect(r0.status).not.toBe(0);
      expect(errOut(r0)).toMatch(/exactly one/);

      const r2 = runRemove(dir, ["-s", "-r", "-n", "x"]);
      expect(r2.status).not.toBe(0);
      expect(errOut(r2)).toMatch(/exactly one/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
