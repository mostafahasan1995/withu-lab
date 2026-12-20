import { describe, expect, it } from "vitest";
import { backendProperty, UNIT_2_ID, UNIT_ID } from "@/test/business-properties";
import { unitNumberTaken, unitNumberText } from "./unit-number";

describe("unit numbers (QA B1, B8)", () => {
  it("reads the backend's number or text, trimmed", () => {
    expect(unitNumberText(101)).toBe("101");
    expect(unitNumberText(" A-2 ")).toBe("A-2");
    expect(unitNumberText("")).toBeNull();
    expect(unitNumberText(null)).toBeNull();
  });

  it("finds a number another unit of the property has (case and spaces ignored)", () => {
    expect(unitNumberTaken(backendProperty, "101")).toBe(true);
    expect(unitNumberTaken(backendProperty, " b-2")).toBe(true);
    expect(unitNumberTaken(backendProperty, "102")).toBe(false);
    // The unit being edited keeps its own number.
    expect(unitNumberTaken(backendProperty, "101", UNIT_ID)).toBe(false);
    expect(unitNumberTaken(backendProperty, "101", UNIT_2_ID)).toBe(true);
    expect(unitNumberTaken(null, "101")).toBe(false);
  });
});
