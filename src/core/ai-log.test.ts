import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { mergeLogEntry } from "./ai-log.js";

describe("mergeLogEntry", () => {
  it("upserts by kind + name + overlapping target", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai-log.json"),
        JSON.stringify(
          {
            version: "0.0.1",
            items: [
              {
                kind: "skill",
                name: "old",
                target: ["cursor"],
                installedAt: "2026-01-01T00:00:00.000Z",
                source: "ai_source/skills/old.md",
              },
            ],
          },
          null,
          2,
        ),
        "utf8",
      );
      await mergeLogEntry(dir, "1.0.0", {
        kind: "skill",
        name: "old",
        target: ["cursor"],
        installedAt: "2026-02-01T00:00:00.000Z",
        source: "ai_source/skills/old.md",
      });
      const raw = await fs.readFile(path.join(dir, "ai-log.json"), "utf8");
      const log = JSON.parse(raw) as {
        version: string;
        items: { installedAt: string; source?: string }[];
      };
      expect(log.version).toBe("1.0.0");
      expect(log.items.length).toBe(1);
      expect(log.items[0].installedAt).toBe("2026-02-01T00:00:00.000Z");
      expect(log.items[0].source).toBe("ai_source/skills/old.md");
      expect(Object.prototype.hasOwnProperty.call(log, "logVersion")).toBe(false);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("keeps a second entry when the same kind + name applies to a different target id", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "asm-test-"));
    try {
      await fs.writeFile(
        path.join(dir, "ai-log.json"),
        JSON.stringify(
          {
            version: "0.0.1",
            items: [
              {
                kind: "skill",
                name: "shared",
                target: ["vscode"],
                installedAt: "2026-01-01T00:00:00.000Z",
                source: "ai_source/skills/shared.md",
              },
            ],
          },
          null,
          2,
        ),
        "utf8",
      );
      await mergeLogEntry(dir, "1.0.0", {
        kind: "skill",
        name: "shared",
        target: ["cursor"],
        installedAt: "2026-02-01T00:00:00.000Z",
        source: "ai_source/skills/shared.mdc",
      });
      const raw = await fs.readFile(path.join(dir, "ai-log.json"), "utf8");
      const log = JSON.parse(raw) as { items: { target: string[]; source?: string }[] };
      expect(log.items.length).toBe(2);
      const vscode = log.items.find((i) => i.target.includes("vscode"));
      const cursor = log.items.find((i) => i.target.includes("cursor"));
      expect(vscode).toBeTruthy();
      expect(cursor).toBeTruthy();
      expect(cursor!.source).toBe("ai_source/skills/shared.mdc");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
