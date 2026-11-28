import { describe, expect, it } from "vitest";
import { chartBox, niceMax, plot, ringDash, shortNumber, yTicks } from "./chart";
import { toBooking } from "./data";
import { formatDay, formatNumber, formatTrend, initialOf } from "./format";

describe("chart geometry", () => {
  it("rounds the axis top so a quarter of it is a round step", () => {
    expect(niceMax(47300)).toBe(60000);
    expect(niceMax(63)).toBe(80);
    expect(niceMax(0)).toBe(4);
    expect(niceMax(3)).toBe(4);
    expect(niceMax(900)).toBe(1000);
    expect(yTicks(47300)).toEqual([0, 15000, 30000, 45000, 60000]);
  });

  it("writes short axis labels", () => {
    expect(shortNumber(45000)).toBe("45k");
    expect(shortNumber(12500)).toBe("12.5k");
    expect(shortNumber(1_500_000)).toBe("1.5m");
    expect(shortNumber(20)).toBe("20");
  });

  it("places points left to right inside the box, higher values higher up", () => {
    const p = plot([
      { label: "01", current: 0, previous: 10 },
      { label: "02", current: 40, previous: 20 },
    ]);
    const bottom = chartBox.height - chartBox.padBottom;
    expect(p.xs.map((x) => x.x)).toEqual([
      chartBox.padStart + chartBox.insetX,
      chartBox.width - chartBox.padEnd - chartBox.insetX,
    ]);
    expect(p.current[0]?.y).toBe(bottom);
    expect(p.current[1]?.y).toBe(chartBox.padTop);
    expect(p.currentPath).toMatch(/^M58 228 L614 12$/);
    expect(p.areaPath.endsWith("Z")).toBe(true);
  });

  it("handles an empty series", () => {
    const p = plot([]);
    expect(p.currentPath).toBe("");
    expect(p.areaPath).toBe("");
  });

  it("computes the ring dash, clamped to 0-100", () => {
    const full = 2 * Math.PI * 10;
    expect(ringDash(100, 10)).toBe(`${Math.round(full * 10) / 10} ${Math.round(full * 10) / 10}`);
    expect(ringDash(150, 10)).toBe(ringDash(100, 10));
    expect(ringDash(-5, 10).startsWith("0 ")).toBe(true);
  });
});

describe("formatting", () => {
  it("formats numbers, trends and days like the design", () => {
    expect(formatNumber(186420)).toBe("186,420");
    expect(formatTrend({ value: 12.8, unit: "percent" })).toBe("+12.8%");
    expect(formatTrend({ value: 3, unit: "count" })).toBe("+3");
    expect(formatTrend({ value: -4.25, unit: "percent" })).toBe("-4.3%");
    expect(formatDay("2026-12-03 14:00:00")).toBe("03/12/2026");
    expect(formatDay(null)).toBe("-");
    expect(initialOf(" عبدالله")).toBe("ع");
  });
});

describe("backend reservation -> dashboard booking", () => {
  it("maps an admin/reservation row", () => {
    const booking = toBooking(
      {
        id: "0b6c1c9e-0000-4000-8000-000000000001",
        unique_id: "BN000123",
        status: "payment_pending",
        from: "2026-12-03 14:00:00",
        final_price: "1450.5",
        user_ordinary: { username: "سارة" },
        units: [{ title: { ar: "شاليه أريج", en: "Areej Chalet" } }],
      },
      "en",
    );
    expect(booking).toEqual({
      id: "0b6c1c9e-0000-4000-8000-000000000001",
      code: "BN000123",
      guest: "سارة",
      unit: "Areej Chalet",
      arrival: "2026-12-03",
      amount: 1450.5,
      status: "payment_pending",
    });
  });

  it("falls back to the property name and skips rows with an unknown status", () => {
    const row = { id: "x1", status: "accept", property: { name: "Palm" } };
    expect(toBooking(row, "ar")?.unit).toBe("Palm");
    expect(toBooking(row, "ar")?.guest).toBe("-");
    expect(toBooking({ id: "x2", status: "weird" }, "ar")).toBeNull();
  });
});
