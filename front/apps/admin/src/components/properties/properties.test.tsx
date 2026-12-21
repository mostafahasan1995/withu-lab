import { describe, expect, it, vi } from "vitest";
import {
  decisionBody,
  parseQuery,
  propertiesHref,
  toPendingList,
  toUnitDetails,
} from "@/lib/properties/units";
import { countOf, render } from "@/test/render";
import { PendingEmpty, PendingError, PendingTable } from "./pending-table";
import { UnitDialog } from "./unit-dialog";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/properties/actions", () => ({ decideUnitAction: async () => ({}) }));

const ID = "0b8f8c4e-3f0a-4c51-9d55-2b2f3c7a1e10";
const ID2 = "1c9a9d5f-4a1b-4d62-8e66-3c3a4d8b2f21";

/** A unit of `notAccepted` / `show` as the backend returns it (trimmed). */
const unitRow = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "U-0042",
  title: "شقة الياسمين 101",
  status: "wait",
  created_at: "2026-12-10T09:30:00.000000Z",
  "main-image": "images/PropertySection/Unit/cover_1.jpg",
  num_person_guest: 4,
  deposit: "20",
  access_time: "15:00:00",
  leaving_time: "12:00:00",
  reservation_type: "auto",
  description: "شقة هادئة قرب الخدمات",
  price: { price: "350.00", type: "day" },
  category: { id: "c1", name: "شقة" },
  unit_type: null,
  images: [
    { id: "i1", image: "images/PropertySection/Unit/a.jpg" },
    { id: "i2", image: "https://evil.example/x.jpg" },
  ],
  property: {
    name: "عقار الياسمين",
    location: { city: "الرياض", neighborhood: "الياسمين", street: "شارع 12" },
    user: { name: "خالد المالكي", phone: "966512345678" },
  },
  ...extra,
});

describe("approvals data (QA B12)", () => {
  it("reads a Laravel page of waiting units", () => {
    const list = toPendingList(
      { data: [unitRow(), { id: "not-a-uuid" }], total: 11, current_page: 2, last_page: 2 },
      2,
    );
    expect(list).toEqual({
      rows: [
        {
          id: ID,
          code: "U-0042",
          title: "شقة الياسمين 101",
          property: "عقار الياسمين",
          owner: "خالد المالكي",
          city: "الرياض",
          createdAt: "2026-12-10",
          cover: "/media/images/PropertySection/Unit/cover_1.jpg",
        },
      ],
      total: 11,
      page: 2,
      lastPage: 2,
    });
    expect(toPendingList([], 1)).toEqual({ rows: [], total: 0, page: 1, lastPage: 1 });
    expect(toPendingList(null, 1)).toBeNull();
  });

  it("reads the details with the allowed photos only", () => {
    const unit = toUnitDetails(unitRow());
    expect(unit).toMatchObject({
      ownerPhone: "966512345678",
      address: "الياسمين، شارع 12",
      category: "شقة",
      unitType: null,
      price: { amount: 350, per: "day" },
      guests: 4,
      deposit: 20,
      checkIn: "15:00",
      checkOut: "12:00",
      reservationType: "auto",
    });
    expect(unit?.photos).toEqual([
      "/media/images/PropertySection/Unit/cover_1.jpg",
      "/media/images/PropertySection/Unit/a.jpg",
    ]);
  });

  it("reads the page, the open unit and the notice from the URL", () => {
    expect(parseQuery({ page: "3", unit: ID, notice: "accepted" })).toEqual({
      page: 3,
      unit: ID,
      notice: "accepted",
    });
    expect(parseQuery({ page: "-1", unit: "x", notice: "deleted" })).toEqual({
      page: 1,
      unit: null,
      notice: null,
    });
    expect(propertiesHref()).toBe("/properties");
    expect(propertiesHref({ page: 2, unit: ID })).toBe(`/properties?page=2&unit=${ID}`);
  });

  it("always sends the note the backend needs, the reason only on a refusal", () => {
    expect(decisionBody("accepted", "ignored")).toEqual({ status: "accepted", message: "" });
    expect(decisionBody("refused", "  الصور غير واضحة ")).toEqual({
      status: "refused",
      message: "الصور غير واضحة",
    });
  });
});

describe("approvals page", () => {
  const list = toPendingList({ data: [unitRow(), unitRow({ id: ID2, title: "فيلا" })] }, 1)!;

  it("lists the units with property, owner, city and date, each opening its review", () => {
    const html = render(<PendingTable list={list} selected={null} />);
    expect(countOf(html, "<tr")).toBe(3);
    for (const text of [
      "شقة الياسمين 101",
      "عقار الياسمين",
      "خالد المالكي",
      "الرياض",
      "10/12/2026",
    ])
      expect(html).toContain(text);
    expect(html).toContain("وحدتان بانتظار الموافقة");
    expect(html).toContain(`href="/properties?unit=${ID}"`);
    expect(render(<PendingTable list={list} selected={null} />, "en")).toContain(
      "2 units waiting for approval",
    );
  });

  it("has an empty and an error state", () => {
    expect(render(<PendingEmpty />)).toContain("لا توجد وحدات بانتظار الموافقة");
    const error = render(<PendingError page={2} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/properties?page=2"');
  });

  it("shows the details read-only with approve and refuse", () => {
    const unit = toUnitDetails(unitRow())!;
    const html = render(
      <UnitDialog result={{ state: "ok", unit }} closeHref="/properties" page={1} />,
    );
    expect(html).toContain('data-dialog="unit"');
    expect(html).toContain("350 ر.س لليلة");
    expect(html).toContain("الصور (2)");
    expect(html).toContain('data-action="accept"');
    expect(html).toContain('data-action="refuse"');
    expect(html).toContain(`name="id" value="${ID}"`);
    expect(html).not.toContain('<input type="text"');
    const en = render(
      <UnitDialog result={{ state: "not_found" }} closeHref="/properties" page={1} />,
      "en",
    );
    expect(en).toContain("This unit does not exist or was already reviewed.");
  });
});
