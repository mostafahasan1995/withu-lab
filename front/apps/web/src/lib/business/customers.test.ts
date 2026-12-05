import { describe, expect, it } from "vitest";
import {
  ACCOUNT_ID,
  backendCustomer,
  backendCustomerShow,
  backendReview,
  BOOKING_ID,
  customersPage,
  PROPERTY_ID,
  REVIEW_ID,
  UNIT_ID,
} from "@/test/business-customers";
import {
  bookingsPage,
  checkCustomer,
  customersListHref,
  customersPageOf,
  customersQuery,
  customerValues,
  filtersOfCustomersHref,
  formatDateTime,
  localPhone,
  noCustomerFilters,
  normalizeCustomerPhone,
  parseCustomerDialog,
  parseCustomerFilters,
  toCustomerDetail,
  toggledCustomerColumns,
  valuesOfAccount,
  type CustomerBooking,
} from "./customers";
import {
  parseReviewFilters,
  parseReviewView,
  reviewsListHref,
  reviewsPageOf,
  reviewsQuery,
  starsOf,
  toggledReviewColumns,
} from "./reviews";

describe("customer list filters and URLs", () => {
  it("reads the URL and drops anything invalid", () => {
    expect(parseCustomerFilters({ q: "  سالم ", hide: "phone,nope,name", page: "3" })).toEqual({
      q: "سالم",
      hide: ["name", "phone"],
      page: 3,
    });
    expect(parseCustomerFilters({ page: "-2", q: "x".repeat(150) }).q).toHaveLength(100);
    expect(parseCustomerFilters({ page: "abc" }).page).toBe(1);
  });

  it("opens one dialog by account id", () => {
    expect(parseCustomerDialog({ delete: ACCOUNT_ID, edit: ACCOUNT_ID })).toEqual({
      type: "delete",
      id: ACCOUNT_ID,
    });
    expect(parseCustomerDialog({ edit: ACCOUNT_ID })).toEqual({ type: "edit", id: ACCOUNT_ID });
    expect(parseCustomerDialog({ edit: "1; drop" })).toBeNull();
    expect(parseCustomerDialog({ add: "1" })).toEqual({ type: "add" });
  });

  it("builds list hrefs and reads them back", () => {
    const f = { q: "سالم", hide: ["phone" as const], page: 2 };
    const href = customersListHref(f, {
      notice: "updated",
      dialog: { type: "edit", id: ACCOUNT_ID },
    });
    expect(href).toBe(
      `/business/customers?q=%D8%B3%D8%A7%D9%84%D9%85&hide=phone&page=2&notice=updated&edit=${ACCOUNT_ID}`,
    );
    expect(filtersOfCustomersHref(customersListHref(f))).toEqual(f);
    expect(filtersOfCustomersHref("https://evil.example/business/customers?q=x")).toEqual(
      noCustomerFilters,
    );
    expect(customersListHref(noCustomerFilters)).toBe("/business/customers");
    expect(toggledCustomerColumns(["phone"], "name")).toEqual(["name", "phone"]);
    expect(toggledCustomerColumns(["phone"], "phone")).toEqual([]);
  });

  it("asks the backend for one page with the search (a leading # dropped)", () => {
    expect(customersQuery({ q: " #10 ", hide: [], page: 2 })).toBe("page=2&per_page=10&q=10");
    expect(customersQuery(noCustomerFilters)).toBe("page=1&per_page=10");
  });
});

describe("customer rows", () => {
  it("maps a backend page", () => {
    const page = customersPageOf(
      customersPage([backendCustomer(), { id: 5 }, backendCustomer({ id: "r2", unique_id: 11 })], {
        total: 12,
        last_page: 2,
      }),
    );
    expect(page?.total).toBe(12);
    expect(page?.lastPage).toBe(2);
    expect(page?.rows).toHaveLength(2);
    expect(page?.rows[0]).toMatchObject({
      accountId: ACCOUNT_ID,
      number: "10",
      name: "سالم السالم",
      identityType: "identity",
      identity: "12345678",
      nationality: "سعودي",
      phone: "966550610408",
      birthDate: "1993-01-22",
      type: "individual",
    });
    expect(page?.rows[1]?.number).toBe("11");
    expect(customersPageOf({ data: "x" })).toBeNull();
  });

  it("maps the details: the owner's record, the account's email, totals and bookings", () => {
    const detail = toCustomerDetail(backendCustomerShow(), "ar");
    expect(detail?.record.name).toBe("سالم السالم");
    expect(detail?.email).toBe("fyjafiwisa@mailinator.com");
    expect(detail?.totalAmount).toBe(27800);
    expect(detail?.bookingsCount).toBe(1);
    expect(detail?.bookings[0]).toEqual({
      id: BOOKING_ID,
      number: "BN000010",
      amount: 100,
      property: "شقة سكنية",
      units: ["شقة سكنية كسوة ديلوكس"],
      createdAt: "2026-04-26T10:22:00.000000Z",
    });
    // An older backend without `business_customer`: the account is shown.
    const old = toCustomerDetail(backendCustomerShow({ business_customer: undefined }), "ar");
    expect(old?.record).toMatchObject({ accountId: ACCOUNT_ID, name: "Account name" });
    expect(toCustomerDetail(null, "ar")).toBeNull();
  });

  it("pages the bookings in memory", () => {
    const rows = Array.from({ length: 23 }, (_, i) => ({ id: String(i) }) as CustomerBooking);
    expect(bookingsPage(rows, 3)).toMatchObject({ page: 3, lastPage: 3 });
    expect(bookingsPage(rows, 3).rows).toHaveLength(3);
    expect(bookingsPage(rows, 9).page).toBe(3);
    expect(bookingsPage([], 1)).toEqual({ rows: [], page: 1, lastPage: 1 });
  });

  it("formats timestamps in Riyadh time with Latin digits", () => {
    expect(formatDateTime("2026-04-26T10:22:00.000000Z", "en")).toMatch(
      /^April 26, 2026.*1:22\sPM$/,
    );
    expect(formatDateTime("2026-04-26T10:22:00.000000Z", "ar")).toMatch(/26.*2026.*1:22/);
    expect(formatDateTime(null, "ar")).toBe("-");
    expect(formatDateTime("nope", "ar")).toBe("-");
  });
});

describe("customer form", () => {
  const filled = {
    username: "سالم",
    phone: "0550610408",
    identity: "12345678",
    identityType: "identity",
    nationality: "سعودي",
    country: "سعودية",
    city: "جدة",
    hasTax: "0",
  };

  it("normalizes Saudi mobiles like the backend's business routes", () => {
    expect(normalizeCustomerPhone("0550610408")).toBe("966550610408");
    expect(normalizeCustomerPhone("55 061 0408")).toBe("966550610408");
    expect(normalizeCustomerPhone("+966550610408")).toBe("966550610408");
    expect(normalizeCustomerPhone("00971501234567")).toBe("971501234567");
    expect(normalizeCustomerPhone("12ab")).toBeNull();
    expect(localPhone("966550610408")).toBe("550610408");
    expect(localPhone("971501234567")).toBe("971501234567");
  });

  it("requires what the backend requires to add", () => {
    const empty = checkCustomer({}, false);
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(Object.keys(empty.fieldErrors).sort()).toEqual(
        ["city", "country", "identity", "identityType", "nationality", "phone", "username"].sort(),
      );
    }
    const bad = checkCustomer({ ...filled, phone: "abc", birthDate: "2026-02-30" }, false);
    expect(bad.ok ? null : bad.fieldErrors).toEqual({
      phone: { code: "phone" },
      birthDate: { code: "date" },
    });
  });

  it("sends an individual without company fields, a company with them", () => {
    const individual = checkCustomer({ ...filled, company: "X", taxNumber: "300" }, false);
    expect(individual).toEqual({
      ok: true,
      body: {
        username: "سالم",
        phone: "966550610408",
        identity_residence: "12345678",
        identity_type: "identity",
        nationality: "سعودي",
        country: "سعودية",
        city: "جدة",
        type: "individual",
      },
    });
    const company = checkCustomer(
      { ...filled, hasTax: "1", company: "شركة", taxNumber: "300", birthDate: "1990-01-02" },
      false,
    );
    expect(company.ok && company.body).toMatchObject({
      type: "company",
      company_name: "شركة",
      tax_number: "300",
      date_of_birth: "1990-01-02",
    });
  });

  it("clears emptied optional fields on edit", () => {
    const edited = checkCustomer({ ...filled, street: "" }, true);
    expect(edited.ok && edited.body).toMatchObject({
      national_address_street: null,
      company_name: "",
      tax_number: null,
      full_address: null,
    });
    expect(edited.ok && "date_of_birth" in edited.body).toBe(false);
  });

  it("fills the dialog from a record and from a WithU account", () => {
    const values = customerValues(customersPageOf(customersPage([backendCustomer()]))!.rows[0]!);
    expect(values).toMatchObject({
      username: "سالم السالم",
      phone: "550610408",
      hasTax: "0",
      birthDate: "1993-01-22",
      neighborhood: "الحي",
    });
    expect(customerValues(null)).toEqual({ identityType: "identity", hasTax: "0" });
    const account = valuesOfAccount({
      id: ACCOUNT_ID,
      username: "Ali",
      phone: "966550610408",
      tax_number: "300",
      type: "company",
      company_name: "Co",
    });
    expect(account).toEqual({
      username: "Ali",
      identityType: "identity",
      hasTax: "1",
      company: "Co",
      taxNumber: "300",
    });
  });
});

describe("unit reviews", () => {
  it("reads filters, the open review and builds hrefs", () => {
    const f = parseReviewFilters({ search: " #9 ", unit: UNIT_ID, hide: "date,x", page: "2" });
    expect(f).toEqual({ search: "#9", unit: UNIT_ID, hide: ["date"], page: 2 });
    expect(parseReviewFilters({ unit: "nope" }).unit).toBeNull();
    expect(reviewsQuery(f)).toBe(`page=2&per_page=10&search=9&unit_id=${UNIT_ID}`);
    expect(reviewsListHref(f, { view: REVIEW_ID })).toBe(
      `/business/reviews/units?search=%239&unit=${UNIT_ID}&hide=date&page=2&view=${REVIEW_ID}`,
    );
    expect(parseReviewView({ view: REVIEW_ID })).toBe(REVIEW_ID);
    expect(parseReviewView({ view: "x" })).toBeNull();
    expect(toggledReviewColumns([], "unit")).toEqual(["unit"]);
  });

  it("maps a backend page with the guest, unit and scores", () => {
    const page = reviewsPageOf(customersPage([backendReview(), null]), "ar");
    expect(page?.rows).toHaveLength(1);
    expect(page?.rows[0]).toEqual({
      id: REVIEW_ID,
      number: "9",
      guest: "سالم السالم",
      guestCity: "صقلية",
      unitId: UNIT_ID,
      unitName: "شقة سكنية كسوة ديلوكس",
      propertyId: PROPERTY_ID,
      text: "عقار مميز وأنصح بالتعامل مع مالك العقار",
      createdAt: "2026-04-26T10:22:00.000000Z",
      scores: { rating: 4.5, cleanliness: 4, accuracy: 5, checkIn: 4, communication: 5 },
    });
    const translated = reviewsPageOf(
      customersPage([backendReview({ translated_data: { reason: "Great place" } })]),
      "en",
    );
    expect(translated?.rows[0]?.text).toBe("Great place");
  });

  it("draws whole and half stars", () => {
    expect(starsOf(4)).toEqual(["full", "full", "full", "full", "empty"]);
    expect(starsOf(3.5)).toEqual(["full", "full", "full", "half", "empty"]);
    expect(starsOf(null)).toEqual(["empty", "empty", "empty", "empty", "empty"]);
    expect(starsOf(5.4)).toEqual(["full", "full", "full", "full", "full"]);
  });
});
