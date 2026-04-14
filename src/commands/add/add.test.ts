import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { add } from "./add.js";
import { readManifest } from "../../core/manifest.js";

/** System temp for isolated project roots. */
function testWorkDir(): string {
  return path.join(os.tmpdir(), "asm-test-");
}

async function writeMinimalManifest(
  dir: string,
  extra: Record<string, unknown> = {},
): Promise<void> {
  await fs.writeFile(
    path.join(dir, "ai.json"),
    JSON.stringify({ version: "1.0.0", ...extra }, null, 2),
    "utf8",
  );
}

describe("add", () => {
  beforeEach(() => {
    process.env.ASM_TEST_LAYOUT_CURSOR = "asm-cursor-layout";
  });
  afterEach(() => {
    delete process.env.ASM_TEST_LAYOUT_CURSOR;
  });

  describe("target and non-interactive prerequisites", () => {
    it("throws for unknown target", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { skills: [] });
        await expect(add({
            projectRoot: dir,
            targets: ["vscode"],
            kind: "skill",
            name: "x",
            source: "x.md",
          })).rejects.toThrow(/Unknown target/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when kind is omitted in non-interactive mode", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { skills: [] });
        await fs.writeFile(path.join(dir, "x.md"), "#\n", "utf8");
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            name: "n",
            source: "x.md",
          })).rejects.toThrow(/Specify a kind/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when --name is missing in non-interactive mode", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { skills: [] });
        await fs.writeFile(path.join(dir, "x.md"), "#\n", "utf8");
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "skill",
            source: "x.md",
          })).rejects.toThrow(/--name is required/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when neither --source nor --package in non-interactive mode (skill)", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { skills: [] });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "skill",
            name: "n",
          })).rejects.toThrow(/Provide --source or --package/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when --url is used for a non-MCP kind without --source", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { skills: [] });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "skill",
            name: "n",
            url: "https://example.com/mcp",
          })).rejects.toThrow(/--url and --mcp-config apply only with --mcp/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when --mcp-config is used for a non-MCP kind without --source", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { skills: [] });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "skill",
            name: "n",
            mcpConfig: "{}",
          })).rejects.toThrow(/--url and --mcp-config apply only with --mcp/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when --name is used with readme", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { readme: "" });
        await fs.writeFile(path.join(dir, "r.md"), "#\n", "utf8");
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "readme",
            name: "x",
            source: "r.md",
          })).rejects.toThrow(/Do not use --name with --readme/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when readme source missing in non-interactive mode", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { readme: "" });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "readme",
          })).rejects.toThrow(/Provide --source in non-interactive mode/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });
  });

  describe("readme", () => {
    it("sets manifest readme and writes ai_source + ai-log", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, {
          readme: "",
          agents: [],
          skills: [],
          rules: [],
          commands: [],
          workflows: [],
          mcps: {},
        });
        await fs.writeFile(path.join(dir, "proj.md"), "# PR\n", "utf8");

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "readme",
          source: "proj.md",
        });

        const m = await readManifest(dir);
        expect(m.readme).toBe("proj.md");

        const logRaw = await fs.readFile(path.join(dir, "ai-log.json"), "utf8");
        const log = JSON.parse(logRaw) as {
          items: { kind: string; name: string; source?: string }[];
        };
        const row = log.items.find((i) => i.kind === "readme" && i.name === "readme");
        expect(row).toBeTruthy();
        expect(row!.source).toBe("ai_source/readme/readme.md");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });
  });

  describe("array-backed kinds (source)", () => {
    it("throws when --source is missing for a non-skill kind in non-interactive mode", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { agents: [] });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "agent",
            name: "n",
          })).rejects.toThrow(/Provide --source in non-interactive mode/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    const kinds = [
      { kind: "agent" as const, key: "agents" as const },
      { kind: "skill" as const, key: "skills" as const },
      { kind: "rule" as const, key: "rules" as const },
      { kind: "command" as const, key: "commands" as const },
      { kind: "workflow" as const, key: "workflows" as const },
    ];

    for (const { kind, key } of kinds) {
      it(`appends a source-backed ${kind} and writes ai_source + ai-log`, async () => {
        const dir = await fs.mkdtemp(testWorkDir());
        try {
          await writeMinimalManifest(dir, { [key]: [] });
          await fs.writeFile(path.join(dir, "blob.md"), `# ${kind}\n`, "utf8");

          await add({
            projectRoot: dir,
            targets: ["cursor"],
            kind,
            name: `setting-${kind}`,
            source: "blob.md",
          });

          const m = await readManifest(dir);
          const list = m[key] as { name: string; source?: string }[] | undefined;
          expect(list?.length).toBe(1);
          expect(list?.[0].name).toBe(`setting-${kind}`);
          expect(list?.[0].source).toBe("blob.md");

          const logRaw = await fs.readFile(path.join(dir, "ai-log.json"), "utf8");
          const log = JSON.parse(logRaw) as {
            items: { kind: string; name: string; source?: string }[];
          };
          const row = log.items.find((i) => i.kind === kind && i.name === `setting-${kind}`);
          expect(row).toBeTruthy();
          expect(row!.source).toContain("ai_source/");
        } finally {
          await fs.rm(dir, { recursive: true, force: true });
        }
      });
    }

    it("appends a source-backed skill and updates ai-log (regression)", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await fs.writeFile(
          path.join(dir, "ai.json"),
          JSON.stringify({ version: "1.0.0", skills: [] }, null, 2),
          "utf8",
        );
        const md = path.join(dir, "hello.md");
        await fs.writeFile(md, "# Hello\n", "utf8");

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "skill",
          name: "hello-skill",
          source: "hello.md",
        });

        const m = await readManifest(dir);
        expect(m.skills?.length).toBe(1);
        expect(m.skills?.[0].name).toBe("hello-skill");
        expect(m.skills?.[0].source).toBe("hello.md");

        const canon = path.join(dir, "ai_source", "skills", "hello-skill.md");
        const body = await fs.readFile(canon, "utf8");
        expect(body).toMatch(/Hello/);

        const logRaw = await fs.readFile(path.join(dir, "ai-log.json"), "utf8");
        const log = JSON.parse(logRaw) as {
          items: { kind: string; name: string; source?: string }[];
        };
        const row = log.items.find((i) => i.kind === "skill" && i.name === "hello-skill");
        expect(row).toBeTruthy();
        expect(row!.source).toBe("ai_source/skills/hello-skill.md");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });
  });

  describe("duplicates and --force", () => {
    it("skips when ai-log already has kind + name + target (non-interactive)", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await fs.writeFile(
          path.join(dir, "ai.json"),
          JSON.stringify(
            {
              version: "1.0.0",
              skills: [{ name: "dup", source: "./a.md" }],
            },
            null,
            2,
          ),
          "utf8",
        );
        await fs.writeFile(
          path.join(dir, "ai-log.json"),
          JSON.stringify(
            {
              version: "1.0.0",
              items: [
                {
                  kind: "skill",
                  name: "dup",
                  target: ["cursor"],
                  installedAt: "2026-01-01T00:00:00.000Z",
                  source: "ai_source/skills/dup.md",
                },
              ],
            },
            null,
            2,
          ),
          "utf8",
        );
        await fs.writeFile(path.join(dir, "a.md"), "# A\n", "utf8");
        await fs.writeFile(path.join(dir, "b.md"), "# B\n", "utf8");

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "skill",
          name: "dup",
          source: "b.md",
        });

        const m = await readManifest(dir);
        expect(m.skills?.length).toBe(1);
        expect(m.skills?.[0].source).toBe("./a.md");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("re-applies when ai-log duplicate and force is true", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await fs.writeFile(
          path.join(dir, "ai.json"),
          JSON.stringify(
            {
              version: "1.0.0",
              skills: [{ name: "dup", source: "./a.md" }],
            },
            null,
            2,
          ),
          "utf8",
        );
        await fs.writeFile(
          path.join(dir, "ai-log.json"),
          JSON.stringify(
            {
              version: "1.0.0",
              items: [
                {
                  kind: "skill",
                  name: "dup",
                  target: ["cursor"],
                  installedAt: "2026-01-01T00:00:00.000Z",
                  source: "ai_source/skills/dup.md",
                },
              ],
            },
            null,
            2,
          ),
          "utf8",
        );
        await fs.writeFile(path.join(dir, "a.md"), "# A\n", "utf8");
        await fs.writeFile(path.join(dir, "b.md"), "# B\n", "utf8");

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "skill",
          name: "dup",
          source: "b.md",
          force: true,
        });

        const m = await readManifest(dir);
        expect(m.skills?.length).toBe(1);
        expect(m.skills?.[0].source).toBe("b.md");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("replaces duplicate rule when force is true", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, {
          rules: [{ name: "r1", source: "./old.mdc" }],
        });
        await fs.writeFile(path.join(dir, "old.mdc"), "# old\n", "utf8");
        await fs.writeFile(path.join(dir, "new.mdc"), "# new\n", "utf8");

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "rule",
          name: "r1",
          source: "new.mdc",
          force: true,
        });

        const m = await readManifest(dir);
        expect(m.rules?.length).toBe(1);
        expect(m.rules?.[0].source).toBe("new.mdc");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });
  });

  describe("MCP", () => {
    it("adds a new MCP server with --url (non-interactive)", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { mcps: {} });

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "mcp",
          name: "srv-a",
          url: "https://example.com/mcp",
        });

        const m = await readManifest(dir);
        expect(m.mcps?.["srv-a"].url).toBe("https://example.com/mcp");

        const mcpPath = path.join(dir, "asm-cursor-layout", "mcp.json");
        const raw = await fs.readFile(mcpPath, "utf8");
        const j = JSON.parse(raw) as { mcpServers: Record<string, { url?: string }> };
        expect(j.mcpServers["srv-a"].url).toBe("https://example.com/mcp");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("adds a new MCP server with --mcp-config JSON (non-interactive)", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { mcps: {} });

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "mcp",
          name: "srv-b",
          mcpConfig: JSON.stringify({ command: "node", args: ["-e", "0"] }),
        });

        const m = await readManifest(dir);
        expect((m.mcps?.["srv-b"] as { command?: string }).command).toBe("node");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("updates existing MCP with --url when --force", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, {
          mcps: { "my-srv": { url: "https://old.example/mcp" } },
        });

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "mcp",
          name: "my-srv",
          url: "https://new.example/mcp",
          force: true,
        });

        const m = await readManifest(dir);
        expect(m.mcps?.["my-srv"].url).toBe("https://new.example/mcp");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("skips MCP when ai-log already has mcp + name + target without --url (non-interactive)", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await fs.writeFile(
          path.join(dir, "ai.json"),
          JSON.stringify(
            {
              version: "1.0.0",
              mcps: { "my-srv": { url: "https://example.com/mcp" } },
            },
            null,
            2,
          ),
          "utf8",
        );
        await fs.writeFile(
          path.join(dir, "ai-log.json"),
          JSON.stringify(
            {
              version: "1.0.0",
              items: [
                {
                  kind: "mcp",
                  name: "my-srv",
                  target: ["cursor"],
                  installedAt: "2026-01-01T00:00:00.000Z",
                },
              ],
            },
            null,
            2,
          ),
          "utf8",
        );

        await add({
          projectRoot: dir,
          targets: ["cursor"],
          kind: "mcp",
          name: "my-srv",
        });

        const m = await readManifest(dir);
        expect(m.mcps?.["my-srv"].url).toBe("https://example.com/mcp");
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when both --url and --mcp-config are set for MCP", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { mcps: {} });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "mcp",
            name: "x",
            url: "https://a.com",
            mcpConfig: "{}",
          })).rejects.toThrow(/either --url or --mcp-config, not both/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when --mcp-config is invalid JSON", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { mcps: {} });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "mcp",
            name: "x",
            mcpConfig: "{not json",
          })).rejects.toThrow(/Invalid JSON for --mcp-config/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws when --mcp-config value is not a JSON object for that server", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { mcps: {} });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "mcp",
            name: "x",
            mcpConfig: "[]",
          })).rejects.toThrow(/must be an object/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it("throws for non-interactive MCP without --url or --mcp-config on new id", async () => {
      const dir = await fs.mkdtemp(testWorkDir());
      try {
        await writeMinimalManifest(dir, { mcps: {} });
        await expect(add({
            projectRoot: dir,
            targets: ["cursor"],
            kind: "mcp",
            name: "brand-new",
          })).rejects.toThrow(/provide --url or --mcp-config/);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });
  });
});
