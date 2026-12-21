import { describe, expect, it, vi } from "vitest";
import { BusinessSidebar } from "@/components/business/shell/sidebar";
import {
  ReviewDialog,
  ReviewsCard,
  ReviewsToolbar,
  ExperienceReviewsCard,
} from "@/components/business/reviews/reviews-list";
import {
  customersPageOf,
  noCustomerFilters,
  toCustomerDetail,
  type CustomersPage,
} from "@/lib/business/customers";
import { noReviewFilters, reviewsPageOf } from "@/lib/business/reviews";
import {
  ACCOUNT_2_ID,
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
import { navigationState } from "@/test/navigation-mock";
import { countOf, render } from "@/test/render";
import { CustomerDetails } from "./customer-details";
import { CustomerDialog } from "./customer-dialog";
import {
  CustomerDeleteDialog,
  CustomersCard,
  CustomersNotice,
  CustomersToolbar,
} from "./customers-list";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/customers-actions", () => ({
  saveCustomerAction: async () => ({}),
  deleteCustomerAction: async () => {},
  checkCustomerPhoneAction: async () => ({ state: "new" }),
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const list = customersPageOf(
  customersPage([
    backendCustomer(),
    backendCustomer({
      id: "r2",
      unique_id: "11",
      user_ordinary_id: ACCOUNT_2_ID,
      username: "شركة النور",
      company_name: "شركة النور",
      identity_type: "residence",
      type: "company",
    }),
  ]),
) as CustomersPage;

describe("sidebar reviews group and customers", () => {
  it("opens the reviews group on its pages and marks the customers link", () => {
    navigationState.pathname = "/business/reviews/units";
    const html = render(
      <BusinessSidebar workspace={{ title: "W", subtitle: "x", initial: "W" }} />,
    );
    expect(html).toMatch(/<details open=""[^>]*data-nav-group="reviews"/);
    expect(html).toContain("التقييمات");
    expect(html).toContain('href="/business/reviews/units"');
    expect(html).toContain('href="/business/reviews/experiences"');
    expect(html).toContain("تقييم العقارات");
    expect(html).toContain("تقييم التجارب");
    expect(html).toContain('href="/business/customers"');
    expect(html).toContain("العملاء");
    navigationState.pathname = "/business/customers/abc";
    const customers = render(
      <BusinessSidebar workspace={{ title: "W", subtitle: "x", initial: "W" }} />,
    );
    expect(customers).toMatch(/<a[^>]*href="\/business\/customers"[^>]*aria-current="page"/);
    expect(customers).not.toMatch(/<details open=""[^>]*data-nav-group="reviews"/);
  });
});

describe("customer list", () => {
  it("renders the toolbar: search, columns and add", () => {
    const html = render(<CustomersToolbar filters={{ ...noCustomerFilters, hide: ["phone"] }} />);
    expect(html).toContain('name="q"');
    expect(html).toContain('placeholder="البحث"');
    expect(html).toContain('<input type="hidden" name="hide" value="phone"/>');
    expect(countOf(html, "data-column=")).toBe(6);
    expect(html).toContain('data-column="phone" data-shown="false"');
    expect(html).toContain('href="/business/customers?hide=phone&amp;add=1"');
    expect(html).not.toContain("style=");
  });

  it("renders the table with the design's columns and a row menu", () => {
    const html = render(<CustomersCard list={list} filters={noCustomerFilters} />);
    for (const head of [
      "المعرف",
      "اسم العميل",
      "نوع الهوية",
      "الهوية / الإقامة",
      "الجنسية",
      "رقم الجوال",
      "اسم الشركة",
      "الاجراء",
    ]) {
      expect(html).toContain(head);
    }
    expect(countOf(html, "data-customer-row=")).toBe(2);
    expect(html).toContain("#10");
    expect(html).toContain("هوية");
    expect(html).toContain("إقامة");
    expect(html).toContain("966550610408");
    expect(html).toContain(`href="/business/customers/${ACCOUNT_ID}"`);
    expect(html).toContain(`href="/business/customers?edit=${ACCOUNT_ID}"`);
    expect(html).toContain(`href="/business/customers?delete=${ACCOUNT_2_ID}"`);
    expect(html).toContain("عميلان");
    expect(html).toContain("عرض 2 من أصل 2 عملاء");
    expect(html).not.toContain("style=");
  });

  it("hides columns and shows the empty states", () => {
    const html = render(
      <CustomersCard list={list} filters={{ ...noCustomerFilters, hide: ["phone", "company"] }} />,
    );
    expect(html).not.toContain('data-col="phone"');
    expect(html).not.toContain("966550610408");
    const empty = { rows: [], total: 0, page: 1, lastPage: 1 };
    expect(render(<CustomersCard list={empty} filters={noCustomerFilters} />)).toContain(
      "لا يوجد عملاء بعد",
    );
    const filtered = render(
      <CustomersCard list={empty} filters={{ ...noCustomerFilters, q: "x" }} />,
    );
    expect(filtered).toContain("لا يوجد عملاء مطابقون");
    expect(filtered).toContain("مسح البحث");
  });

  it("renders the add dialog with the check button and every design field", () => {
    const html = render(<CustomerDialog filters={noCustomerFilters} record={null} />);
    expect(html).toContain("اضافة عميل");
    expect(html).toContain("يرجى تعبئة المعلومات التالية لاضافة عميل");
    expect(html).toContain('data-phone-check-button="true"');
    expect(html).toContain("تحقق");
    for (const name of [
      "username",
      "phone",
      "identity",
      "identityType",
      "nationality",
      "birthDate",
      "country",
      "address",
      "city",
      "hasTax",
      "company",
      "taxNumber",
      "neighborhood",
      "street",
      "buildingNum",
      "postalCode",
      "subNumber",
    ]) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain("+966");
    expect(html).toContain('src="/business/national-address.webp"');
    expect(html).toContain("سيتم تطبيق التعديلات على هذا السجل فقط.");
    expect(html).not.toContain('name="id"');
    expect(html).not.toContain("style=");
  });

  it("fills the edit dialog from the record, without the check button", () => {
    const record = list.rows[1]!;
    const html = render(<CustomerDialog filters={noCustomerFilters} record={record} />);
    expect(html).toContain("تعديل العميل");
    expect(html).toContain(`name="id" value="${ACCOUNT_2_ID}"`);
    expect(html).toContain('value="شركة النور"');
    expect(html).toMatch(/name="hasTax"[^>]*checked=""/);
    expect(html).not.toContain('data-phone-check-button="true"');
  });

  it("asks before deleting and posts the account id", () => {
    const html = render(
      <CustomerDeleteDialog id={ACCOUNT_ID} filters={{ ...noCustomerFilters, q: "x" }} />,
    );
    expect(html).toContain("هل أنت متأكد من حذف العميل؟");
    expect(html).toContain("لا يمكنك استعادة هذا العميل بعد حذفه!");
    expect(html).toContain(`name="id" value="${ACCOUNT_ID}"`);
    expect(html).toContain('name="back" value="/business/customers?q=x"');
    expect(html).toContain("تأكيد");
  });

  it("shows notices", () => {
    expect(render(<CustomersNotice notice="created" />)).toContain("تمت إضافة العميل.");
    expect(render(<CustomersNotice notice="delete_failed" />)).toContain('role="alert"');
  });
});

describe("customer details", () => {
  const detail = toCustomerDetail(backendCustomerShow(), "ar")!;

  it("shows the totals, the record and the bookings with a link to each", () => {
    const html = render(<CustomerDetails customer={detail} page={1} />);
    expect(html).toContain("27,800");
    expect(html).toContain("2026-11-24");
    expect(html).toContain("سالم السالم");
    expect(html).toContain("فرد");
    expect(html).toContain("fyjafiwisa@mailinator.com");
    expect(html).toContain("سعودية - صقلية");
    expect(html).toContain("1993-01-22");
    expect(html).toContain("#BN000010");
    expect(html).toContain("100 SAR");
    expect(html).toContain("شقة سكنية كسوة ديلوكس");
    expect(html).toContain(`href="/business/bookings/${BOOKING_ID}"`);
    expect(html).toContain("حجز واحد");
    expect(html).not.toContain("style=");
  });

  it("renders in English", () => {
    const html = render(<CustomerDetails customer={detail} page={1} />, "en");
    expect(html).toContain("Customer information");
    expect(html).toContain("Individual");
    expect(html).toContain("April 26, 2026");
  });
});

describe("unit reviews", () => {
  const reviews = reviewsPageOf(customersPage([backendReview()]), "ar")!;

  it("renders the toolbar with the unit filter", () => {
    const html = render(
      <ReviewsToolbar
        filters={{ ...noReviewFilters, unit: UNIT_ID }}
        units={[{ id: UNIT_ID, title: "شقة 1" }]}
      />,
    );
    expect(html).toContain('name="search"');
    expect(html).toContain(`<input type="hidden" name="unit" value="${UNIT_ID}"/>`);
    expect(html).toContain("شقة 1");
    expect(html).toContain('data-unit="all"');
    expect(html).toContain(`href="/business/reviews/units?unit=${UNIT_ID}"`);
    expect(countOf(html, "data-column=")).toBe(4);
  });

  it("renders the table: number, guest and city, unit link, text, date and the eye", () => {
    const html = render(<ReviewsCard list={reviews} filters={noReviewFilters} />);
    expect(html).toContain("#9");
    expect(html).toContain("سالم السالم");
    expect(html).toContain("صقلية");
    expect(html).toContain(`href="/business/properties/${PROPERTY_ID}"`);
    expect(html).toContain("عقار مميز وأنصح بالتعامل مع مالك العقار");
    expect(html).toContain(`href="/business/reviews/units?view=${REVIEW_ID}"`);
    expect(html).toContain("تقييم واحد");
    expect(html).not.toContain("style=");
  });

  it("shows the scores dialog with stars", () => {
    const html = render(<ReviewDialog row={reviews.rows[0]!} filters={noReviewFilters} />);
    for (const label of ["التقييم", "النظافة", "الدقة", "تسجيل الوصول", "التواصل"]) {
      expect(html).toContain(label);
    }
    expect(countOf(html, "data-score=")).toBe(5);
    expect(countOf(html, 'data-star="half"')).toBe(1);
    expect(html).toContain('aria-label="4.5 من 5"');
    expect(html).not.toContain("style=");
  });

  it("shows the experience reviews empty state", () => {
    const html = render(<ExperienceReviewsCard />);
    expect(html).toContain("لا توجد تقييمات للتجارب بعد");
    expect(html).toContain('data-state="empty"');
  });
});
