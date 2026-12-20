import { describe, expect, it } from "vitest";
import { phoneDigits, saudiMobile } from "./saudi-phone";

describe("phoneDigits (what the phone input keeps)", () => {
  it("keeps digits only, Arabic-Indic digits as 0-9, at most 12", () => {
    expect(phoneDigits("05ab12-34 56")).toBe("05123456");
    expect(phoneDigits("+966 51 234 5678")).toBe("966512345678");
    expect(phoneDigits("٠٥١٢٣٤٥٦٧٨")).toBe("0512345678");
    expect(phoneDigits("۰۵۱۲۳۴۵۶۷۸")).toBe("0512345678");
    expect(phoneDigits("05123456789012345")).toBe("051234567890");
    expect(phoneDigits("letters")).toBe("");
  });
});

describe("saudiMobile", () => {
  it.each(["0512345678", "512345678", "966512345678", "+966512345678", "٠٥١٢٣٤٥٦٧٨"])(
    "takes %p",
    (raw) => {
      expect(saudiMobile(raw)).toEqual({ local: "0512345678", international: "966512345678" });
    },
  );

  it.each(["", "0412345678", "051234567", "05123456789", "00966512345678", "966412345678", "abc"])(
    "refuses %p",
    (raw) => {
      expect(saudiMobile(raw)).toBeNull();
    },
  );
});
