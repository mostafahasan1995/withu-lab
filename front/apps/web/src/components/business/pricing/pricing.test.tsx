import { describe, expect, it, vi } from "vitest";
import { BusinessSidebar } from "@/components/business/shell/sidebar";
import { toCouponRow, toDealRow, toOfferRow } from "@/lib/business/promo-rows";
import { noPromoFilters, promoPageOf, type PromoPage } from "@/lib/business/promos";
import { navigationState } from "@/test/navigation-mock";
import {
  backendCoupon,
  backendDealUnit,
  backendOffer,
  COUPON_2_ID,
  COUPON_ID,
  DEAL_ID,
  OFFER_ID,
  pageOf,
  UNIT_2_ID,
  UNIT_ID,
} from "@/test/business-pricing";
import { countOf, render } from "@/test/render";
import { CouponDialog, DealDialog, OfferDialog } from "./promo-dialogs";
import {
  PromoCard,
  PromoDeleteDialog,
  PromoNoticeBanner,
  PromoPageHeader,
  PromoToolbar,
} from "./promo-list";
import { CouponsTable, DealsTable, OffersTable } from "./promo-tables";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/promos-actions", () => ({
  savePromoAction: async () => ({}),
  togglePromoAction: async () => {},
  deletePromoAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const page = <Row,>(rows: unknown[], toRow: (raw: unknown) => Row | null): PromoPage<Row> =>
  promoPageOf(pageOf(rows), toRow) as PromoPage<Row>;

const coupons = page(
  [
    backendCoupon(),
    backendCoupon({ id: COUPON_2_ID, unique_id: "11", status: "inactive", type_coupon: "percent" }),
  ],
  toCouponRow,
);
const offers = page([backendOffer()], toOfferRow);
const deals = page(
  [
    backendDealUnit(),
    backendDealUnit({ id: UNIT_2_ID, unique_id: "22", title: "شاليه", latest_deal: null }),
  ],
  toDealRow,
);
const now = Date.parse("2026-12-02T07:58:55Z");

describe("sidebar pricing group", () => {
  it("lists the four pricing pages in order and opens on one of them", () => {
    navigationState.pathname = "/business/pricing/offers";
    const html = render(
      <BusinessSidebar
        workspace={{ title: "مساحة الاعمال", subtitle: "إدارة الاعمال", initial: "W" }}
      />,
    );
    expect(html).toContain('data-nav-group="pricing"');
    expect(html).toMatch(/<details open=""[^>]*data-nav-group="pricing"/);
    const order = [
      "/business/pricing/prices",
      "/business/pricing/coupons",
      "/business/pricing/offers",
      "/business/pricing/deals",
    ].map((href) => html.indexOf(`href="${href}"`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const label of ["الأسعار", "قائمة الأسعار", "أكواد الخصم", "العروض", "الصفقات"]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/href="\/business\/pricing\/offers" aria-current="page"/);
    navigationState.pathname = "/business/bookings";
    const closed = render(
      <BusinessSidebar workspace={{ title: "x", subtitle: "y", initial: "W" }} />,
    );
    expect(closed).not.toMatch(/<details open=""[^>]*data-nav-group="pricing"/);
  });
});

describe("coupons list", () => {
  it("shows the design's columns, checkboxes, switches and row menu", () => {
    const html = render(
      <PromoCard kind="coupons" list={coupons} filters={noPromoFilters} addLabel="x">
        <CouponsTable list={coupons} filters={noPromoFilters} />
      </PromoCard>,
    );
    for (const text of [
      "أكواد الخصم",
      "المعرف",
      "اسم الكوبون",
      "كود الكوبون",
      "مرات الاستخدام",
      "المرات المتبقية",
      "قيمة الخصم",
      "الحالة",
      "الإجراء",
      "الكل",
      "فعال",
      "غير فعال",
      "FG463453",
      "19/05/2026",
      "22/05/2026",
      "#10",
      "#11",
      "عرض 2 من أصل كودين",
    ]) {
      expect(html).toContain(text);
    }
    // The design's copy errors ("العقود") are not repeated.
    expect(html).not.toContain("العقود");
    expect(html).toContain("10 ر.س");
    expect(html).toContain("10 %");
    expect(countOf(html, 'data-bulk="true"')).toBe(2);
    expect(html).toContain('form="coupons-bulk"');
    expect(html).toContain('data-select-all="true"');
    expect(countOf(html, 'role="switch"')).toBe(2);
    expect(html).toContain('data-switch="on"');
    expect(html).toContain('data-switch="off"');
    expect(html).toContain(`href="/business/pricing/coupons?edit=${COUPON_ID}"`);
    expect(html).toContain(`href="/business/pricing/coupons?delete=${COUPON_ID}"`);
    expect(html).not.toContain("style=");
  });

  it("hides the columns chosen in the menu", () => {
    const filters = { ...noPromoFilters, hide: ["code" as const, "remaining" as const] };
    const html = render(<CouponsTable list={coupons} filters={filters} />);
    expect(html).not.toContain("FG463453");
    expect(html).not.toContain("المرات المتبقية");
    expect(html).toContain("اسم الكوبون");
  });

  it("has search by code, sort, columns, the hidden bulk delete and the add button", () => {
    const html = render(
      <PromoToolbar kind="coupons" filters={noPromoFilters} addLabel="إضافة كوبون" bulk />,
    );
    expect(html).toContain('placeholder="البحث برقم الكود"');
    expect(html).toContain("الأحدث أولاً");
    expect(html).toContain("الأقدم أولاً");
    expect(html).toContain("الأعمدة");
    expect(html).toContain('id="coupons-bulk"');
    expect(html).toMatch(
      /data-bulk-delete="true" class="hidden [^"]*group-has-\[\[data-bulk\]:checked\]\/promos:inline-flex/,
    );
    expect(html).toContain('href="/business/pricing/coupons?add=1"');
    expect(html).toContain("إضافة كوبون");
  });

  it("opens the add and edit dialogs (the code is read-only on edit)", () => {
    const add = render(<CouponDialog filters={noPromoFilters} row={null} />);
    for (const text of [
      "إضافة كوبون",
      "اسم الكوبون",
      "كود الكوبون",
      "مرات الاستخدام",
      "التاريخ الفعال",
      "نوع الخصم",
      "الخصم",
      "سعر ثابت",
      "نسبة مئوية",
      "إضافة",
      "إلغاء",
      "سيتم تطبيق التعديلات على هذا السجل فقط.",
    ]) {
      expect(add).toContain(text);
    }
    expect(add).not.toContain("readOnly");
    expect(add).not.toContain('name="id"');
    const row = coupons.rows[0] ?? null;
    const edit = render(<CouponDialog filters={noPromoFilters} row={row} />);
    expect(edit).toContain("تعديل كوبون");
    expect(edit).toContain(`name="id" value="${COUPON_ID}"`);
    expect(edit).toMatch(/id="promo-code"[^>]*readOnly=""[^>]*name="code"/);
    expect(edit).toContain('value="FG463453"');
    expect(edit).toContain('value="2026-05-19"');
    expect(edit).toContain("حفظ");
    expect(edit).not.toContain("style=");
  });

  it("asks before deleting one or the ticked coupons", () => {
    const one = render(
      <PromoDeleteDialog kind="coupons" ids={[COUPON_ID]} filters={noPromoFilters} />,
    );
    expect(one).toContain("هل أنت متأكد من حذف الكوبون؟");
    expect(one).toContain("لا يمكنك استعادة هذا الكوبون بعد حذفه!");
    expect(one).toContain(`name="ids" value="${COUPON_ID}"`);
    const many = render(
      <PromoDeleteDialog kind="coupons" ids={[COUPON_ID, COUPON_2_ID]} filters={noPromoFilters} />,
    );
    expect(many).toContain("هل أنت متأكد من حذف 2 كوبونات؟");
    expect(many).toContain(`name="ids" value="${COUPON_ID},${COUPON_2_ID}"`);
  });
});

describe("offers list", () => {
  it("shows the offer columns with property and unit", () => {
    const html = render(<OffersTable list={offers} filters={noPromoFilters} />);
    for (const text of [
      "اسم العرض",
      "اسم العقار",
      "اسم الوحدة",
      "عدد مرات الاستخدام",
      "قيمة العرض",
      "عرض عطلة الأسبوع",
      "شقة سكنية كسوة ديلوكس",
      "شقة مميزة",
      "10 %",
      "#9",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(`href="/business/pricing/offers?edit=${OFFER_ID}"`);
    // Long names wrap so the table stays inside its card.
    expect(html).toMatch(/data-cell="property" class="[^"]*whitespace-normal/);
    expect(html).toMatch(/data-cell="usage" class="[^"]*whitespace-nowrap/);
  });

  it("opens the offer dialog with the units and the one-offer-per-period note", () => {
    const html = render(
      <OfferDialog
        filters={noPromoFilters}
        row={offers.rows[0] ?? null}
        units={[{ id: UNIT_2_ID, title: "شاليه" }]}
      />,
    );
    expect(html).toContain("تعديل عرض");
    expect(html).toContain("يمكنك اضافة عرض واحد فقط ضمن مجال تاريخ معين");
    // The offer's own unit stays in the list.
    expect(html).toContain(`value="${UNIT_ID}"`);
    expect(html).toContain("شاليه");
    const add = render(<OfferDialog filters={noPromoFilters} row={null} units={[]} />);
    expect(add).toContain("إضافة عرض");
    expect(add).toContain("اختر وحدة");
  });

  it("shows a conflict notice when an offer cannot be switched on", () => {
    const html = render(<PromoNoticeBanner kind="offers" notice="conflict" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("يوجد عرض فعال آخر للوحدة نفسها");
  });
});

describe("deals list", () => {
  it("shows the unit, prices, timer, the price button and the approval switch", () => {
    const html = render(<DealsTable list={deals} filters={noPromoFilters} now={now} />);
    for (const text of [
      "اسم الوحدة",
      "السعر",
      "سعر الصفقة",
      "المؤقت",
      "تعديل السعر",
      "الموافقة",
      "شقة مفروشة",
      "100 ر.س",
      "60 ر.س",
      "01:01:05",
      "00:00:00",
      "تعديل سعر الصفقة",
      "اضافة سعر الصفقة",
      "#7",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(`href="/business/pricing/deals?deal=${UNIT_ID}"`);
    expect(html).toContain(`href="/business/pricing/deals?deal=${UNIT_2_ID}"`);
    expect(html).toContain(`href="/business/pricing/deals?delete=${DEAL_ID}"`);
    // No running deal: the approval switch is off and cannot be used, and there is no menu.
    expect(html).toContain('data-switch="none"');
    expect(html).toContain('data-switch="on"');
    expect(countOf(html, 'data-dropdown="actions-')).toBe(1);
    expect(html).not.toContain('data-bulk="true"');
  });

  it("creates a deal, or edits the running deal's price", () => {
    const create = render(<DealDialog filters={noPromoFilters} row={deals.rows[1]!} />);
    expect(create).toContain("انشاء صفقة");
    expect(create).toContain("اضافة/تعديل سعر الصفقة");
    expect(create).toContain(`name="unitId" value="${UNIT_ID}"`.replace(UNIT_ID, UNIT_2_ID));
    expect(create).toContain('name="unitPrice" value="100"');
    expect(create).not.toContain('name="id"');
    expect(create).toMatch(/data-save-promo="true"[^>]*>حفظ</);
    const edit = render(<DealDialog filters={noPromoFilters} row={deals.rows[0]!} />);
    expect(edit).toContain("تعديل صفقة");
    expect(edit).toContain(`name="id" value="${DEAL_ID}"`);
    expect(edit).toContain('value="60"');
  });

  it("has no add button nor bulk delete, and renders in English", () => {
    const html = render(<PromoToolbar kind="deals" filters={noPromoFilters} bulk={false} />);
    expect(html).toContain('placeholder="البحث برقم الصفقة"');
    expect(html).not.toContain("data-add=");
    expect(html).not.toContain("data-bulk-delete");
    const en = render(<DealsTable list={deals} filters={noPromoFilters} now={now} />, "en");
    expect(en).toContain("Deal price");
    expect(en).toContain("Add deal price");
    const header = render(<PromoPageHeader kind="deals" />, "en");
    expect(header).toContain("Pricing");
    expect(header).toContain("Deals");
  });
});
