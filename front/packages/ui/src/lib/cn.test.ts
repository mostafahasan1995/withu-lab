import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("merges conflicting Tailwind classes, last one wins", () => {
    expect(cn("px-2 bg-primary", "px-4")).toBe("bg-primary px-4");
  });

  it("drops falsy values", () => {
    expect(cn("ms-2", false, undefined, "me-2")).toBe("ms-2 me-2");
  });
});
