import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { asmPackageVersion } from "../../core/pkg-version.js";

describe("asm version command", () => {
  it("prints the same semver as package.json", () => {
    const cliJs = path.join(process.cwd(), "dist", "cli.js");
    const pkg = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as {
      version?: string;
    };
    const expected = pkg.version ?? "0.0.0";

    const r = spawnSync(process.execPath, [cliJs, "version"], {
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim()).toBe(expected);
    expect(asmPackageVersion()).toBe(expected);
  });

  it("prints the same semver via global -v", () => {
    const cliJs = path.join(process.cwd(), "dist", "cli.js");
    const expected = asmPackageVersion();

    const r = spawnSync(process.execPath, [cliJs, "-v"], {
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim()).toBe(expected);
  });
});
