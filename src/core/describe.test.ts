import { describe, it, expect } from "vitest";
import { describeFromMarkdown } from "./describe.js";

describe("describeFromMarkdown", () => {
  it("uses first markdown heading", () => {
    expect(describeFromMarkdown("# Title\n\nbody")).toBe("Title");
  });
  it("uses first non-empty line when no heading", () => {
    expect(describeFromMarkdown("\n\nHello")).toBe("Hello");
  });
  it("returns empty for blank", () => {
    expect(describeFromMarkdown("   \n  ")).toBe("");
  });
});
