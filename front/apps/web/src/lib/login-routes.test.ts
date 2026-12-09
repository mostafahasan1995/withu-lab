import { describe, expect, it } from "vitest";
import { guestRedirect, loginHref, loginKindFor } from "./login-routes";

describe("login routes", () => {
  it("the business area uses the business form, the account pages the user form", () => {
    expect(loginKindFor("/ar/business")).toBe("business");
    expect(loginKindFor("/en/business/bookings/12?tab=1")).toBe("business");
    expect(loginKindFor("/business/hr/employees")).toBe("business");
    expect(loginKindFor("/ar/account")).toBe("user");
    expect(loginKindFor("/ar/account/bookings")).toBe("user");
  });

  it("other pages have no fixed form (the chooser decides)", () => {
    expect(loginKindFor("/ar")).toBeNull();
    expect(loginKindFor("/ar/stays")).toBeNull();
    expect(loginKindFor("/ar/businesses")).toBeNull();
    expect(loginKindFor("/ar/accounting")).toBeNull();
  });

  it("builds the form links with next (and the email tab for users only)", () => {
    expect(loginHref("ar", "business", "/ar/business/bookings?x=1")).toBe(
      "/ar/login/business?next=%2Far%2Fbusiness%2Fbookings%3Fx%3D1",
    );
    expect(loginHref("en", "user")).toBe("/en/login/user");
    expect(loginHref("ar", "user", "/ar/account", "email")).toBe(
      "/ar/login/user?method=email&next=%2Far%2Faccount",
    );
    expect(loginHref("ar", "business", undefined, "email")).toBe("/ar/login/business");
  });

  it("sends a guest to the form of the page, keeping the page", () => {
    expect(guestRedirect("ar", "/ar/business/terms")).toBe(
      "/ar/login/business?next=%2Far%2Fbusiness%2Fterms",
    );
    expect(guestRedirect("ar", "/ar/account")).toBe("/ar/login/user?next=%2Far%2Faccount");
  });
});
