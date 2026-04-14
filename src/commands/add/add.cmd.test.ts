import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, it, expect } from "vitest";

function cliJs(): string {
  return path.join(process.cwd(), "dist", "cli.js");
}

function runAdd(cwd: string, args: string[]) {
  return spawnSync(process.execPath, [cliJs(), "add", ...args], {
    cwd,
    encoding: "utf8",
  });
}

function errOut(r: { stderr?: string | Buffer; stdout?: string | Buffer }): string {
  const e = r.stderr;
  const o = r.stdout;
  return `${e != null ? String(e) : ""}${o != null ? String(o) : ""}`;
}

describe("asm add (command)", () => {
  beforeEach(() => {
    process.env.ASM_TEST_LAYOUT_CURSOR = "asm-cursor-layout";
  });
  afterEach(() => {
    delete process.env.ASM_TEST_LAYOUT_CURSOR;
  });

  it("adds a skill from a source file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "s.md"), "# S\n", "utf8");

      const r = runAdd(dir, ["-t", "cursor", "-s", "-n", "cmd-skill", "--source", "s.md"]);
      expect(r.status, errOut(r)).toBe(0);

      const raw = fs.readFileSync(path.join(dir, "ai.json"), "utf8");
      const m = JSON.parse(raw) as { skills?: { name: string; source: string }[] };
      expect(m.skills?.length).toBe(1);
      expect(m.skills?.[0].name).toBe("cmd-skill");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero for unknown target", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "s.md"), "#\n", "utf8");

      const r = runAdd(dir, ["-t", "other", "-s", "-n", "x", "--source", "s.md"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/Unknown target/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when more than one kind flag is passed", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [], agents: [] }, null, 2),
        "utf8",
      );
      const r = runAdd(dir, ["-t", "cursor", "-a", "-s", "-n", "x", "--source", "y.md"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/at most one/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when --name is missing (non-interactive)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "s.md"), "#\n", "utf8");

      const r = runAdd(dir, ["-t", "cursor", "-s", "--source", "s.md"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/--name is required/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when neither --source nor --package is given (skill)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
        "utf8",
      );

      const r = runAdd(dir, ["-t", "cursor", "-s", "-n", "only-name"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/Provide --source or --package/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("adds an MCP entry with --url", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", mcps: {} }, null, 2),
        "utf8",
      );

      const r = runAdd(dir, [
        "-t",
        "cursor",
        "-m",
        "-n",
        "cli-mcp",
        "--url",
        "https://example.com/mcp",
      ]);
      expect(r.status, errOut(r)).toBe(0);

      const raw = fs.readFileSync(path.join(dir, "ai.json"), "utf8");
      const m = JSON.parse(raw) as { mcps?: Record<string, { url?: string }> };
      expect(m.mcps?.["cli-mcp"]?.url).toBe("https://example.com/mcp");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("adds an agent with --source", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", agents: [] }, null, 2),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "agent.md"), "# Agent\n", "utf8");

      const r = runAdd(dir, [
        "-t",
        "cursor",
        "-a",
        "-n",
        "cli-agent",
        "--source",
        "agent.md",
      ]);
      expect(r.status, errOut(r)).toBe(0);

      const raw = fs.readFileSync(path.join(dir, "ai.json"), "utf8");
      const m = JSON.parse(raw) as { agents?: { name: string; source?: string }[] };
      expect(m.agents?.[0].source).toBe("agent.md");
      expect(m.agents?.[0].name).toBe("cli-agent");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("sets readme with --readme --source", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-readme-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify(
          {
            version: "1.0.0",
            readme: "",
            agents: [],
            skills: [],
            rules: [],
            commands: [],
            workflows: [],
            mcps: {},
          },
          null,
          2,
        ),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "r.md"), "# Readme\n", "utf8");

      const r = runAdd(dir, ["-t", "cursor", "--readme", "--source", "r.md"]);
      expect(r.status, errOut(r)).toBe(0);

      const m = JSON.parse(fs.readFileSync(path.join(dir, "ai.json"), "utf8")) as {
        readme?: string;
      };
      expect(m.readme).toBe("r.md");
      expect(fs.existsSync(path.join(dir, "ai_source", "readme", "readme.md"))).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when --name is used with --readme", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-readme-name-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", readme: "", skills: [] }, null, 2),
        "utf8",
      );
      fs.writeFileSync(path.join(dir, "r.md"), "#\n", "utf8");

      const r = runAdd(dir, ["-t", "cursor", "--readme", "-n", "x", "--source", "r.md"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/Do not use --name with --readme/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when --readme without --source (non-interactive)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-readme-nosrc-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", readme: "" }, null, 2),
        "utf8",
      );

      const r = runAdd(dir, ["-t", "cursor", "--readme"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/Provide --source/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits non-zero for new MCP without --url or --mcp-config", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asm-add-cmd-"));
    try {
      fs.writeFileSync(
        path.join(dir, "ai.json"),
        JSON.stringify({ version: "1.0.0", mcps: {} }, null, 2),
        "utf8",
      );

      const r = runAdd(dir, ["-t", "cursor", "-m", "-n", "only-id"]);
      expect(r.status).not.toBe(0);
      expect(errOut(r)).toMatch(/provide --url or --mcp-config/i);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
