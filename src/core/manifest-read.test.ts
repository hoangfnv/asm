import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { readManifest, writeManifest } from "./manifest.js";

describe("readManifest", () => {
  it("fails with a clear message when ai.json is missing", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await expect(readManifest(dir)).rejects.toThrow(/Missing ai\.json.*asm init/);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("parses version, mcps object, and array kinds", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "2.0.0",
          agents: [{ name: "a", source: "./x.md" }],
          mcps: {
            "server-one": { url: "https://example.com/mcp" },
          },
        }),
        "utf8",
      );
      const m = await readManifest(dir);
      expect(m.version).toBe("2.0.0");
      expect(m.agents?.length).toBe(1);
      expect(m.agents?.[0].name).toBe("a");
      expect(m.mcps).toEqual({
        "server-one": { url: "https://example.com/mcp" },
      });
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("parses package-only skill (npx skills add/remove)", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          skills: [
            {
              name: "s",
              package: "vercel-labs/next-skills",
            },
          ],
        }),
        "utf8",
      );
      const m = await readManifest(dir);
      expect(m.skills?.[0].package).toBe("vercel-labs/next-skills");
      expect(m.skills?.[0].source).toBe(undefined);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("rejects source and package together on skills", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          skills: [
            {
              name: "s",
              source: "./a.md",
              package: "x",
            },
          ],
        }),
        "utf8",
      );
      await expect(readManifest(dir)).rejects.toThrow(/either "source" or "package", not both/);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("drops unknown item fields (only name/source/package are kept)", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          agents: [
            {
              name: "a",
              source: "./x.md",
              command: "ignored",
              commandInteractive: true,
            },
          ],
        }),
        "utf8",
      );
      const m = await readManifest(dir);
      expect(m.agents?.[0]).toEqual({ name: "a", source: "./x.md" });
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("parses optional readme (agent readme source)", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          readme: "./docs/AGENTS.md",
        }),
        "utf8",
      );
      const m = await readManifest(dir);
      expect(m.readme).toBe("./docs/AGENTS.md");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("accepts empty readme and trims whitespace to empty", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          readme: "",
        }),
        "utf8",
      );
      const a = await readManifest(dir);
      expect(a.readme).toBe("");

      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          readme: "   ",
        }),
        "utf8",
      );
      const b = await readManifest(dir);
      expect(b.readme).toBe("");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects non-string readme', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          readme: null,
        }),
        "utf8",
      );
      await expect(readManifest(dir)).rejects.toThrow(/readme.*string/);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("rejects mcps array", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai.json"),
        JSON.stringify({
          version: "1.0.0",
          mcps: [],
        }),
        "utf8",
      );
      await expect(readManifest(dir)).rejects.toThrow(/must be a non-array object/);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});

describe("writeManifest", () => {
  it("round-trips arrays and mcps", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await writeManifest(dir, {
        version: "1.0.0",
        readme: "./agent.md",
        skills: [{ name: "a", source: "./s.md" }],
        mcps: { srv: { url: "https://example.com/mcp" } },
      });
      const m = await readManifest(dir);
      expect(m.version).toBe("1.0.0");
      expect(m.readme).toBe("./agent.md");
      expect(m.skills?.[0].name).toBe("a");
      expect(m.mcps?.srv.url).toBe("https://example.com/mcp");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
