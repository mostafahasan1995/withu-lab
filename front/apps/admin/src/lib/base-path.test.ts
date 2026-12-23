import { describe, expect, it } from "vitest";
import { adminPath, adminUrl } from "./base-path";

describe("admin redirect destinations", () => {
  it("keeps login, logout and settings redirects inside the admin application", () => {
    expect(adminPath("/ar", "/admin")).toBe("/admin/ar");
    expect(adminPath("/en/login", "/admin")).toBe("/admin/en/login");
    expect(adminPath("/ar/settings/banners?notice=saved", "/admin")).toBe(
      "/admin/ar/settings/banners?notice=saved",
    );
  });
  it("preserves destinations that already include the base path", () => {
    expect(adminPath("/admin/ar/properties", "/admin")).toBe("/admin/ar/properties");
    expect(adminPath("/admin?next=x", "/admin")).toBe("/admin?next=x");
  });
  it("supports deployment on a dedicated domain root", () => {
    expect(adminPath("/ar/login", "")).toBe("/ar/login");
  });
  it("rejects external redirect destinations", () => {
    expect(() => adminPath("https://example.com", "/admin")).toThrow();
    expect(() => adminPath("//example.com", "/admin")).toThrow();
  });
});

describe("absolute admin redirect URLs", () => {
  it("keeps login and settings destinations on the shared origin", () => {
    expect(adminUrl("/ar", "https://v2.withu.sa", "/admin")).toBe("https://v2.withu.sa/admin/ar");
    expect(adminUrl("/ar/settings/banners?notice=saved", "https://v2.withu.sa", "/admin")).toBe(
      "https://v2.withu.sa/admin/ar/settings/banners?notice=saved",
    );
  });
  it("does not duplicate the base path", () => {
    expect(adminUrl("/admin/ar", "https://v2.withu.sa", "/admin")).toBe(
      "https://v2.withu.sa/admin/ar",
    );
  });
  it("supports a dedicated admin domain without a base path", () => {
    expect(adminUrl("/en/login", "https://admin.example.com", "")).toBe(
      "https://admin.example.com/en/login",
    );
  });
});
