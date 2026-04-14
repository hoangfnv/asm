import fs from "node:fs/promises";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { init, scaffoldManifest } from "./init.js";
import { readManifest } from "../../core/manifest.js";
import { asmPackageVersion } from "../../core/pkg-version.js";

function testWorkDir(): string {
  return path.join(process.cwd(), "asm-test-");
}

describe("scaffoldManifest", () => {
  it("has version, readme \"\", and empty keys", () => {
    const m = scaffoldManifest("2.0.0");
    expect(m.version).toBe("2.0.0");
    expect(m.readme).toBe("");
    expect(m.agents).toEqual([]);
    expect(m.skills).toEqual([]);
    expect(m.rules).toEqual([]);
    expect(m.commands).toEqual([]);
    expect(m.workflows).toEqual([]);
    expect(m.mcps).toEqual({});
  });
});

describe("init", () => {
  it("writes ai.json only", async () => {
    const dir = await fs.mkdtemp(testWorkDir());
    try {
      await init({ projectRoot: dir });
      const m = await readManifest(dir);
      expect(m.version).toBe(asmPackageVersion());
      expect(m.readme).toBe("");
      expect(m.agents?.length).toBe(0);
      expect(m.mcps).toEqual({});
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("refuses to overwrite without --force", async () => {
    const dir = await fs.mkdtemp(testWorkDir());
    try {
      await init({ projectRoot: dir });
      await expect(init({ projectRoot: dir })).rejects.toThrow(/already exists/);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("overwrites with force", async () => {
    const dir = await fs.mkdtemp(testWorkDir());
    try {
      await init({ projectRoot: dir });
      await init({ projectRoot: dir, force: true });
      const m = await readManifest(dir);
      expect(m.version).toBe(asmPackageVersion());
      expect(m.readme).toBe("");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
