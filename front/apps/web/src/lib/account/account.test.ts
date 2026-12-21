import { describe, expect, it } from "vitest";
import { noFilters } from "@/lib/business/query";
import {
  cancelModeOf,
  cancelRefusalOf,
  myBookingRowsOf,
  myBookingsHref,
  myBookingsQuery,
  payUnitOf,
} from "./bookings";
import {
  checkPassword,
  checkProfile,
  cleanOrdinaryPhone,
  mySecurityHref,
  parseMySecurityDialog,
  parseProfileNotice,
  passwordDay,
  personalHref,
  profileValues,
  toMyProfile,
} from "./profile";
import {
  myReviewsHref,
  myReviewsPageOf,
  myReviewsQuery,
  noMyReviewFilters,
  parseMyReviewFilters,
  scoreText,
  toggledMyReviewColumns,
} from "./reviews";
import { accountRoutes, myBookingHref } from "./routes";

describe("user dashboard routes", () => {
  it("lives under /account", () => {
    expect(Object.values(accountRoutes).every((href) => href.startsWith("/account/"))).toBe(true);
    expect(myBookingHref("a b")).toBe("/account/bookings/a%20b");
  });
});

describe("my bookings", () => {
  const raw = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    unique_id: `BN${id}`,
    status: "accept",
    reservation_source: "with_u",
    final_price: "200",
    created_at: "2026-11-23T08:00:00.000000Z",
    user_ordinary: { username: "سالم السالم" },
    units: [{ title: "شقة سكنية" }],
    ...extra,
  });

  it("keeps the filters in the URL and asks the backend for one page", () => {
    expect(myBookingsHref(noFilters)).toBe("/account/bookings");
    const f = { ...noFilters, search: "BN1", status: "pending" as const, page: 2 };
    expect(myBookingsHref(f, { booking: "x" })).toBe(
      "/account/bookings?q=BN1&status=pending&page=2&booking=x",
    );
    expect(myBookingsQuery(f, 10)).toBe("page=2&per_page=10&search=BN1&status=pending");
  });

  it("maps the rows with the backend's can_cancel flag", () => {
    const rows = myBookingRowsOf(
      { data: [raw("1", { can_cancel: true }), raw("2"), { id: "bad" }] },
      "ar",
    );
    expect(rows.map((r) => [r.id, r.code, r.canCancel, r.guest, r.unit, r.amount])).toEqual([
      ["1", "BN1", true, "سالم السالم", "شقة سكنية", 200],
      ["2", "BN2", false, "سالم السالم", "شقة سكنية", 200],
    ]);
  });

  it("reads the countdown, the request and the pay window's unit of a booking waiting to pay", () => {
    const [waiting, paid] = myBookingRowsOf(
      {
        data: [
          raw("1", {
            status: "payment_pending",
            payment_due_in: 85491,
            final_price: "3833.05",
            price_calculation_details: {
              partial_amount: 1152.9,
              balance: 2680.15,
              details_unit_prices: [{ deposit: 30 }],
            },
            property: { name: "شقق كسوة", location: { city: "جدة", neighborhood: "حي الشاطئ" } },
            units: [
              {
                title: "شقة سكنية كسوة ديلوكس",
                reservation_type: "request",
                "main-image": "images/PropertySection/Unit/cover.webp",
                rating_details: { current_overall_rating: 3.8 },
              },
            ],
          }),
          raw("2", { units: [{ title: "شقة", reservation_type: "auto" }] }),
        ],
      },
      "ar",
    );
    expect(waiting).toMatchObject({
      paymentDueIn: 85491,
      fromRequest: true,
      pay: { deposit: 1152.9, total: 3833.05, balance: 2680.15 },
      unitCard: { title: "شقة سكنية كسوة ديلوكس", place: "جدة · حي الشاطئ", rating: 3.8 },
    });
    expect(waiting?.unitCard?.photo).toContain("cover.webp");
    expect(paid).toMatchObject({ paymentDueIn: null, fromRequest: false, pay: null });
    // No reviews: no rating; no unit title: the property's name.
    expect(
      payUnitOf(
        { property: { name: "منتجع" }, units: [{ rating_details: { current_overall_rating: 0 } }] },
        "ar",
      ),
    ).toEqual({ photo: null, title: "منتجع", place: null, rating: null });
    expect(payUnitOf({}, "ar")).toBeNull();
  });

  it("asks for a request only for a confirmed WithU booking", () => {
    expect(cancelModeOf({ status: "accept", source: "with_u" })).toBe("request");
    expect(cancelModeOf({ status: "accept", source: null })).toBe("request");
    expect(cancelModeOf({ status: "accept", source: "reception" })).toBe("now");
    expect(cancelModeOf({ status: "pending", source: "with_u" })).toBe("now");
    expect(cancelModeOf({ status: "payment_pending", source: "with_u" })).toBe("now");
  });

  it("reads the backend's refusals", () => {
    expect(cancelRefusalOf("The reservation date has passed and cannot be canceled.")).toBe(
      "passed",
    );
    expect(
      cancelRefusalOf(
        "The reservation cannot be canceled as it violates the lessor's terms and conditions. Cancellations are not allowed 3 days before the booking start date.",
      ),
    ).toBe("terms");
    expect(
      cancelRefusalOf("A cancellation request has already been submitted for this reservation.."),
    ).toBe("already_requested");
    expect(cancelRefusalOf("The reservation has already been canceled.")).toBe("already_cancelled");
    expect(cancelRefusalOf("something else")).toBeNull();
    expect(cancelRefusalOf(undefined)).toBeNull();
  });
});

describe("my reviews", () => {
  it("parses the URL, toggles columns and builds the backend query", () => {
    const f = parseMyReviewFilters({ search: " #12 ", hide: "value,unknown,unit", page: "3" });
    expect(f).toEqual({ search: "#12", hide: ["unit", "value"], page: 3 });
    expect(myReviewsHref(f)).toBe("/account/reviews?search=%2312&hide=unit%2Cvalue&page=3");
    expect(myReviewsQuery(f)).toBe("page=3&per_page=10&search=12");
    expect(myReviewsHref(noMyReviewFilters)).toBe("/account/reviews");
    expect(toggledMyReviewColumns(["value"], "unit")).toEqual(["unit", "value"]);
    expect(toggledMyReviewColumns(["unit", "value"], "unit")).toEqual(["value"]);
  });

  it("maps a page of reviews with the six scores", () => {
    const page = myReviewsPageOf(
      {
        data: [
          {
            id: "r1",
            unique_id: "PYT000001",
            reason: "عقار مميز",
            rating: "3.0",
            cleanliness: "3.0",
            accuracy: "4.5",
            check_in: "3.0",
            communication: "2.0",
            value: "9",
            created_at: "2026-05-20T07:00:00.000000Z",
            unit: { id: "u1", title: "شقة سكنية كسوة ديلوكس" },
          },
        ],
        total: 4,
        current_page: 1,
        last_page: 1,
      },
      "ar",
    );
    expect(page?.total).toBe(4);
    expect(page?.rows[0]).toMatchObject({
      number: "PYT000001",
      unitName: "شقة سكنية كسوة ديلوكس",
      text: "عقار مميز",
      scores: { rating: 3, cleanliness: 3, accuracy: 4.5, checkIn: 3, communication: 2 },
      value: 5,
    });
    expect(myReviewsPageOf({ nope: true }, "ar")).toBeNull();
    expect(scoreText(4.5)).toBe("4.5");
    expect(scoreText(3)).toBe("3");
    expect(scoreText(null)).toBe("-");
  });
});

describe("profile", () => {
  const data = {
    id: "u1",
    username: "سالم السالم",
    type: "individual",
    email: "salem@example.com",
    phone: "0550000000",
    identity_type: "identity",
    identity_residence: "11111111",
    date_of_birth: "1995-05-10",
    nationality: "سعودي",
    last_update_password_at: "2026-05-20T09:00:00.000Z",
    national_address_country: "السعودية",
    national_address_building_num: "1234",
  };

  it("reads the user's profile", () => {
    const profile = toMyProfile(data);
    expect(profile).toMatchObject({
      name: "سالم السالم",
      type: "individual",
      identityType: "identity",
      identityNumber: "11111111",
      birthDate: "1995-05-10",
      passwordUpdatedAt: "2026-05-20T09:00:00.000Z",
      address: { country: "السعودية", buildingNum: "1234", street: null },
    });
    expect(toMyProfile({ ...data, type: "alien", identity_type: "x" })).toMatchObject({
      type: null,
      identityType: null,
    });
    expect(toMyProfile(null)).toBeNull();
    expect(toMyProfile({ username: "no id" })).toBeNull();
    expect(profileValues(toMyProfile(data)!).birthDate).toBe("1995-05-10");
  });

  it("needs the full name, checks formats and sends only filled fields", () => {
    expect(checkProfile({ name: " ", email: "bad", birthDate: "2026-02-30", type: "x" })).toEqual({
      ok: false,
      fieldErrors: { name: "required", email: "email", birthDate: "date", type: "choice" },
    });
    expect(
      checkProfile({
        name: " سالم ",
        email: "",
        type: "company",
        identityType: "residence",
        identityNumber: "2222",
        birthDate: "1990-01-31",
        nationality: "",
      }),
    ).toEqual({
      ok: true,
      body: {
        username: "سالم",
        type: "company",
        identity_type: "residence",
        identity_residence: "2222",
        date_of_birth: "1990-01-31",
      },
    });
  });

  it("checks the new password twice and lets the old one be empty", () => {
    expect(checkPassword({ newPassword: "short", confirmPassword: "other" })).toEqual({
      ok: false,
      fieldErrors: { newPassword: "short", confirmPassword: "mismatch" },
    });
    expect(checkPassword({})).toEqual({
      ok: false,
      fieldErrors: { newPassword: "required", confirmPassword: "required" },
    });
    expect(checkPassword({ newPassword: "new-pass-1", confirmPassword: "new-pass-1" })).toEqual({
      ok: true,
      body: { new_password: "new-pass-1" },
    });
    expect(
      checkPassword({
        oldPassword: "old",
        newPassword: "new-pass-1",
        confirmPassword: "new-pass-1",
      }),
    ).toEqual({ ok: true, body: { old_password: "old", new_password: "new-pass-1" } });
  });

  it("keeps the phone as typed (ordinary logins use it as is)", () => {
    expect(cleanOrdinaryPhone(" 055 123-4567 ")).toBe("0551234567");
    expect(cleanOrdinaryPhone("+966551234567")).toBe("+966551234567");
    expect(cleanOrdinaryPhone("1234")).toBeNull();
    expect(cleanOrdinaryPhone("05abc")).toBeNull();
  });

  it("builds the dialog and notice URLs", () => {
    expect(mySecurityHref({ dialog: "password" })).toBe(
      "/account/settings/security?dialog=password",
    );
    expect(mySecurityHref({ notice: "phone_updated" })).toBe(
      "/account/settings/security?notice=phone_updated",
    );
    expect(personalHref({ edit: true })).toBe("/account/settings/personal?dialog=edit");
    expect(parseMySecurityDialog({ dialog: "phone" })).toBe("phone");
    expect(parseMySecurityDialog({ dialog: "nope" })).toBeNull();
    expect(parseProfileNotice({ notice: "password_updated" })).toBe("password_updated");
    expect(parseProfileNotice({ notice: "x" })).toBeNull();
    expect(passwordDay("2026-05-20T22:30:00.000Z")).toBe("21/05/2026");
    expect(passwordDay(null)).toBeNull();
  });
});
