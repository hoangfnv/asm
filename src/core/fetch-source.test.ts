import { describe, it, expect } from "vitest";
import { runNpxSkills } from "./fetch-source.js";

describe("runNpxSkills", () => {
  it("throws if package name is empty", () => {
    // Synchronous throw
    expect(() => runNpxSkills("/tmp", "add", "")).toThrow(/package is empty/);
  });

  it("throws if package name contains shell metacharacters", () => {
    // Synchronous throw (validation happens before spawn)
    expect(() => runNpxSkills("/tmp", "add", "pkg; rm -rf /")).toThrow(
      /Invalid package name/,
    );
  });

  it("throws if package name contains backticks", () => {
    // Synchronous throw (validation happens before spawn)
    expect(() => runNpxSkills("/tmp", "add", "`whoami`")).toThrow(
      /Invalid package name/,
    );
  });

  it("throws if package name contains pipes", () => {
    // Synchronous throw (validation happens before spawn)
    expect(() => runNpxSkills("/tmp", "add", "pkg | cat /etc/passwd")).toThrow(
      /Invalid package name/,
    );
  });

  it("accepts valid scoped package names (validation only)", () => {
    // Should not throw on validation - the promise will reject later when npx fails
    // but we're only testing that validation passes
    expect(() => {
      runNpxSkills("/tmp", "add", "@scope/valid-package");
    }).not.toThrow(/Invalid package name/);
  });

  it("accepts valid unscoped package names (validation only)", () => {
    // Should not throw on validation - the promise will reject later when npx fails
    // but we're only testing that validation passes
    expect(() => {
      runNpxSkills("/tmp", "add", "valid-package-name");
    }).not.toThrow(/Invalid package name/);
  });
});
