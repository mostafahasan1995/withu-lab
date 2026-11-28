import { describe, expect, it } from "vitest";
import { visitorIp, visitorIpOf } from "./visitor";

const from = (values: Record<string, string>) => new Headers(values);

describe("visitorIpOf", () => {
  it("takes the last X-Forwarded-For entry, the one the proxy wrote", () => {
    expect(visitorIpOf(from({ "x-forwarded-for": "203.0.113.9" }))).toBe("203.0.113.9");
    // A client can put anything in front; only the proxy's entry counts.
    expect(visitorIpOf(from({ "x-forwarded-for": "1.2.3.4, 10.0.0.1 , 203.0.113.9" }))).toBe(
      "203.0.113.9",
    );
    expect(visitorIpOf(from({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it("falls back to X-Real-IP, and gives nothing for a missing or odd value", () => {
    expect(visitorIpOf(from({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(visitorIpOf(from({}))).toBeUndefined();
    expect(visitorIpOf(from({ "x-forwarded-for": "1.2.3.4, unknown" }))).toBeUndefined();
    expect(visitorIpOf(from({ "x-forwarded-for": "evil.example" }))).toBeUndefined();
  });
});

describe("visitorIp", () => {
  it("gives nothing outside a request", async () => {
    await expect(visitorIp()).resolves.toBeUndefined();
  });
});
