import { describe, it, expect } from "vitest";
import { sanitizeName } from "./sanitize-name.js";

describe("sanitizeName", () => {
  it("trims and replaces unsafe chars", () => {
    expect(sanitizeName("  foo/bar  ")).toBe("foo-bar");
  });
  it("returns underscore for empty result", () => {
    expect(sanitizeName("///")).toBe("_");
  });
});
