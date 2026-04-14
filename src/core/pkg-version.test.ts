import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { asmPackageVersion } from "./pkg-version.js";

describe("asmPackageVersion", () => {
  it("matches package.json version", () => {
    const pkgPath = path.join(process.cwd(), "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: string };
    expect(asmPackageVersion()).toBe(pkg.version ?? "0.0.0");
  });
});
