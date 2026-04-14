import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, it, expect } from "vitest";

function cliJs(): string {
  return path.join(process.cwd(), "dist", "cli.js");
}

describe("asm install (command)", () => {
  beforeEach(() => {
    process.env.ASM_TEST_LAYOUT_CURSOR = "asm-cursor-layout";
  });
  afterEach(() => {
    delete process.env.ASM_TEST_LAYOUT_CURSOR;
  });

  it("skips updating AGENTS.md when it exists (non-interactive); still writes ai_source", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-install-readme-skip-"));
    try {
      const srcPath = path.join(dir, "agent-src.md");
      fs.writeFileSync(srcPath, "# From manifest\n", "utf8");
      fs.writeFileSync(path.join(dir, "AGENTS.md"), "# User file\n", "utf8");
      const manifest = {
        version: "1.0.0",
        readme: "agent-src.md",
      };
      fs.writeFileSync(path.join(dir, "ai.json"), JSON.stringify(manifest, null, 2), "utf8");

      const r = spawnSync(process.execPath, [cliJs(), "install", "-t", "cursor"], {
        cwd: dir,
        encoding: "utf8",
      });
      expect(r.status).toBe(0);

      const canon = path.join(dir, "ai_source", "readme", "readme.md");
      expect(fs.existsSync(canon)).toBe(true);
      expect(fs.readFileSync(canon, "utf8")).toBe("# From manifest\n");
      expect(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")).toBe("# User file\n");
      expect(r.stdout ?? "").toMatch(/skipped updating AGENTS\.md/);
      expect(r.stdout ?? "").toMatch(/readme: skipped \(readme target file exists\) 1/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("overwrites AGENTS.md when install --force and file exists", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-install-readme-force-"));
    try {
      const srcPath = path.join(dir, "agent-src.md");
      fs.writeFileSync(srcPath, "# From manifest\n", "utf8");
      fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Old\n", "utf8");
      const manifest = {
        version: "1.0.0",
        readme: "agent-src.md",
      };
      fs.writeFileSync(path.join(dir, "ai.json"), JSON.stringify(manifest, null, 2), "utf8");

      const r = spawnSync(process.execPath, [cliJs(), "install", "-t", "cursor", "-f"], {
        cwd: dir,
        encoding: "utf8",
      });
      expect(r.status).toBe(0);
      const agentMd = path.join(dir, "AGENTS.md");
      expect(fs.readFileSync(agentMd, "utf8")).toBe("# From manifest\n");
      expect(fs.lstatSync(agentMd).isSymbolicLink()).toBe(true);
      expect(r.stdout ?? "").toMatch(/readme: installed 1/);
      expect(r.stdout ?? "").not.toMatch(/skipped \(readme target file exists\)/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("writes AGENTS.md and ai_source/readme/readme.md for manifest readme", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-install-readme-"));
    try {
      const srcPath = path.join(dir, "agent-src.md");
      fs.writeFileSync(srcPath, "# Agent readme\n", "utf8");
      const manifest = {
        version: "1.0.0",
        readme: "agent-src.md",
      };
      fs.writeFileSync(path.join(dir, "ai.json"), JSON.stringify(manifest, null, 2), "utf8");

      const r = spawnSync(process.execPath, [cliJs(), "install", "-t", "cursor"], {
        cwd: dir,
        encoding: "utf8",
      });
      expect(r.status).toBe(0);

      const canon = path.join(dir, "ai_source", "readme", "readme.md");
      expect(fs.existsSync(canon)).toBe(true);
      const rootAgent = path.join(dir, "AGENTS.md");
      expect(fs.existsSync(rootAgent)).toBe(true);
      expect(fs.readFileSync(rootAgent, "utf8")).toBe("# Agent readme\n");
      expect(fs.lstatSync(rootAgent).isSymbolicLink()).toBe(true);

      const log = JSON.parse(fs.readFileSync(path.join(dir, "ai-log.json"), "utf8")) as {
        items: { kind: string; name: string; source?: string }[];
      };
      const row = log.items.find((i) => i.kind === "readme" && i.name === "readme");
      expect(row).toBeTruthy();
      expect(row!.source).toBe("ai_source/readme/readme.md");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("materializes ai_source and ai-log.json for a source-backed skill", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-install-cmd-"));
    try {
      const skillPath = path.join(dir, "skill.md");
      fs.writeFileSync(skillPath, "# Skill\n", "utf8");
      const manifest = {
        version: "1.0.0",
        skills: [{ name: "cli-skill", source: "skill.md" }],
      };
      fs.writeFileSync(path.join(dir, "ai.json"), JSON.stringify(manifest, null, 2), "utf8");

      const r = spawnSync(process.execPath, [cliJs(), "install", "-t", "cursor"], {
        cwd: dir,
        encoding: "utf8",
      });
      expect(r.status).toBe(0);

      const canon = path.join(dir, "ai_source", "skills", "cli-skill.md");
      expect(fs.existsSync(canon)).toBe(true);

      const log = JSON.parse(fs.readFileSync(path.join(dir, "ai-log.json"), "utf8")) as {
        version: string;
        items: { kind: string; name: string; source?: string }[];
      };
      expect(log.version).toBe("1.0.0");
      const row = log.items.find((i) => i.kind === "skill" && i.name === "cli-skill");
      expect(row).toBeTruthy();
      expect(row!.source).toBe("ai_source/skills/cli-skill.md");
      expect(r.stdout ?? "").toMatch(/asm: summary:\nasm:\s{3}skill: installed 1/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("second install skips source rows already in ai-log for the target (summary shows duplicate skips)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-install-cmd-"));
    try {
      const skillPath = path.join(dir, "skill.md");
      fs.writeFileSync(skillPath, "# Skill\n", "utf8");
      const manifest = {
        version: "1.0.0",
        skills: [{ name: "cli-skill", source: "skill.md" }],
      };
      fs.writeFileSync(path.join(dir, "ai.json"), JSON.stringify(manifest, null, 2), "utf8");

      const r1 = spawnSync(process.execPath, [cliJs(), "install", "-t", "cursor"], {
        cwd: dir,
        encoding: "utf8",
      });
      expect(r1.status).toBe(0);

      const r2 = spawnSync(process.execPath, [cliJs(), "install", "-t", "cursor"], {
        cwd: dir,
        encoding: "utf8",
      });
      expect(r2.status).toBe(0);
      expect(r2.stdout ?? "").toMatch(/asm: summary:\nasm:\s{3}skill: skipped \(duplicate\) 1/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
