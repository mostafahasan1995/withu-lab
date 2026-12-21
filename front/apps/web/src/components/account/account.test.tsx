import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MyProfile } from "@/lib/account/profile";
import { noFilters } from "@/lib/business/query";
import { navigationState } from "@/test/navigation-mock";
import { countOf, linkTag, render } from "@/test/render";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";
import { SettingsTitle } from "./account-parts";
import { MyBookingMenu } from "./my-booking-menu";
import { MyBookingsEmpty, MyBookingsToolbar } from "./my-bookings";
import { MyReviewsCard, MyReviewsToolbar } from "./my-reviews";
import { MyDeactivateDialog, MyPhoneDialog, PasswordDialog, SecurityCards } from "./my-security";
import { accountNav, accountPageOf, isAccountActive } from "./nav";
import { EditProfileDialog, EditProfileLink, PersonalInfoView } from "./personal-info";
import { UserShell } from "./user-shell";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/auth-actions", () => ({ logoutAction: async () => {} }));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/account/actions", () => ({
  cancelMyBookingAction: async () => ({ ok: true, mode: "now" }),
  saveProfileAction: async () => ({}),
  changePasswordAction: async () => ({}),
  myPhoneChangeAction: async () => ({}),
  deactivateMyAccountAction: async () => {},
  saveMyLocationAction: async () => ({}),
}));
vi.mock("@/lib/business/account-settings-actions", () => ({
  phoneChangeAction: async () => ({}),
  saveLocationAction: async () => ({}),
}));

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const profile: MyProfile = {
  name: "سالم السالم",
  type: "individual",
  email: "vaqijubuna@mailinator.com",
  phone: "0554355534",
  identityType: "identity",
  identityNumber: "11111111",
  birthDate: "1995-05-10",
  nationality: "سعودي",
  passwordUpdatedAt: "2026-05-20T09:00:00.000Z",
  address: {
    country: null,
    neighborhood: null,
    street: null,
    buildingNum: null,
    postalCode: null,
    subNumber: null,
  },
};

beforeEach(() => {
  navigationState.pathname = "/account/bookings";
});

describe("user dashboard messages", () => {
  it("has the same keys in Arabic and English", () => {
    expect(keys(en.web.userDashboard).sort()).toEqual(keys(ar.web.userDashboard).sort());
  });
});

describe("user dashboard nav", () => {
  it("has the design's pages in order, each with a page file", () => {
    expect(accountNav.map((entry) => entry.key)).toEqual([
      "bookings",
      "reviews",
      "favorites",
      "settingsSection",
      "personal",
      "security",
      "location",
      "notifications",
    ]);
    const app = new URL("../../app/[locale]/", import.meta.url).pathname;
    for (const entry of accountNav) {
      if (!("href" in entry)) continue;
      // The pages sit in the (dashboard) route group, under the shell.
      const page = entry.href.replace(/^\/account\//, "account/(dashboard)/");
      expect(existsSync(`${app}${page}/page.tsx`), entry.href).toBe(true);
    }
    expect(isAccountActive("/account/bookings/123", "/account/bookings")).toBe(true);
    expect(isAccountActive("/account/bookingsx", "/account/bookings")).toBe(false);
    expect(accountPageOf("/account/settings/security")).toBe("security");
  });
});

describe("user shell", () => {
  const shell = (locale: "ar" | "en" = "ar") =>
    render(
      <UserShell signedInAs="مسجّل الدخول كـ مستخدم">
        <p>page body</p>
      </UserShell>,
      locale,
    );

  it("renders the sidebar, the design's top bar and the menu buttons", () => {
    const html = shell();
    expect(html).toContain("<p>page body</p>");
    expect(html).toContain('data-testid="workspace-card"');
    expect(html).toContain("مساحة الافراد");
    expect(html).toContain("إدارة الافراد");
    expect(html).toContain("لوحة التحكم");
    for (const label of [
      "حجوزاتي",
      "تقييماتي",
      "اعدادات الحساب",
      "معلومات شخصية",
      "تسجيل الدخول والامان",
      "معلومات الموقع",
      "اشعارات",
    ]) {
      expect(html).toContain(label);
    }
    // The logo also links to the bookings; the nav entry is the current page.
    expect(html).toMatch(/<a href="\/account\/bookings" aria-current="page"/);
    expect(countOf(html, 'aria-current="page"')).toBe(1);
    expect(linkTag(html, "/account/reviews")).not.toContain("aria-current");
    expect(countOf(html, "data-nav-section=")).toBe(1);
    expect(html).toContain('action="/ar/account/bookings"');
    expect(html).toContain("Ctrl K");
    expect(html).toContain('data-topbar="notifications"');
    expect(html).toContain('data-topbar="chat"');
    expect(html).toContain('aria-controls="account-drawer"');
    expect(html).not.toContain('id="account-drawer"');
    expect(html).not.toContain("style=");
  });

  it("marks the settings page and renders in English", () => {
    navigationState.pathname = "/account/settings/location";
    const html = shell("en");
    expect(linkTag(html, "/account/settings/location")).toContain('aria-current="page"');
    expect(html).toContain("My bookings");
    expect(html).toContain("Dashboard");
  });
});

describe("my bookings", () => {
  it("has the search and the status filter", () => {
    const html = render(<MyBookingsToolbar filters={{ ...noFilters, status: "pending" }} />);
    expect(html).toContain('action="/ar/account/bookings"');
    expect(html).toContain('name="q"');
    expect(html).toContain("كل الحالات");
    expect(html).toMatch(/<option value="pending" selected="">/);
  });

  it("offers the stays when there is no booking yet", () => {
    expect(render(<MyBookingsEmpty filters={noFilters} />)).toContain("لا توجد حجوزات بعد");
    expect(render(<MyBookingsEmpty filters={{ ...noFilters, search: "x" }} />)).toContain(
      'href="/account/bookings"',
    );
  });

  it("starts with a closed ⋮ menu", () => {
    const html = render(<MyBookingMenu id="b1" code="BN1" canCancel mode="now" />);
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("خيارات الحجز BN1");
    expect(html).not.toContain('role="menu"');
  });
});

describe("my reviews", () => {
  const list = {
    rows: [
      {
        id: "r1",
        number: "PYT000001",
        guest: null,
        guestCity: null,
        unitId: "u1",
        unitName: "شقة سكنية كسوة ديلوكس",
        propertyId: null,
        text: "عقار مميز",
        createdAt: "2026-05-20T07:00:00.000000Z",
        scores: { rating: 3, cleanliness: 3, accuracy: 3, checkIn: 3, communication: 3 },
        value: 3,
      },
    ],
    total: 4,
    page: 1,
    lastPage: 1,
  };

  it("shows the design's columns and hides the chosen ones", () => {
    const all = render(<MyReviewsCard list={list} filters={{ search: null, hide: [], page: 1 }} />);
    for (const title of [
      "المعرف",
      "الوحدة",
      "الوصف",
      "التاريخ",
      "التقييم",
      "النظافة",
      "الدقة",
      "تسجيل الوصول",
      "التواصل",
      "القيمة",
    ]) {
      expect(all).toContain(`>${title}</th>`);
    }
    expect(all).toContain("PYT000001");
    expect(all).toContain("عرض 1 من أصل 4 تقييمات");
    const some = render(
      <MyReviewsCard list={list} filters={{ search: null, hide: ["value", "unit"], page: 1 }} />,
    );
    expect(some).not.toContain(">القيمة</th>");
    expect(some).not.toContain("شقة سكنية كسوة ديلوكس");
    const toolbar = render(
      <MyReviewsToolbar filters={{ search: null, hide: ["value"], page: 1 }} />,
    );
    expect(toolbar).toContain("الأعمدة");
    expect(toolbar).toContain('href="/account/reviews"');
  });

  it("has an empty state", () => {
    const html = render(
      <MyReviewsCard
        list={{ rows: [], total: 0, page: 1, lastPage: 1 }}
        filters={{ search: null, hide: [], page: 1 }}
      />,
    );
    expect(html).toContain("لا توجد تقييمات بعد");
  });
});

describe("personal info", () => {
  it("shows the profile and the identity facts", () => {
    const html = render(
      <>
        <SettingsTitle page="personal" actions={<EditProfileLink />} />
        <PersonalInfoView profile={profile} />
      </>,
    );
    for (const text of [
      "معلومات شخصية",
      "تعديل المعلومات",
      "سالم السالم",
      "نوع الحساب",
      "فرد",
      "vaqijubuna@mailinator.com",
      "0554355534",
      "بيانات الحساب",
      "معلومات الهوية",
      "هوية",
      "11111111",
      "10/05/1995",
      "سعودي",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('href="/account/settings/personal?dialog=edit"');
  });

  it("opens the edit dialog filled, with the phone read only", () => {
    const html = render(<EditProfileDialog profile={profile} />);
    expect(html).toContain("تعديل بيانات الملف الشخصي");
    expect(html).toMatch(/id="profile-name"[^>]*value="سالم السالم"/);
    expect(html).toMatch(/<option value="individual" selected="">فرد<\/option>/);
    expect(html).toMatch(
      /id="profile-birthDate"[^>]*type="date"|type="date"[^>]*id="profile-birthDate"/,
    );
    expect(html).toMatch(/id="profile-phone"[^>]*disabled=""/);
    expect(html).toContain('data-save-profile="true"');
  });
});

describe("login and security", () => {
  it("shows the password and phone cards and the deactivate button", () => {
    const html = render(
      <SecurityCards phone="9665161561561" passwordUpdatedAt="2026-05-20T09:00:00.000Z" />,
    );
    expect(html).toContain("كلمة المرور");
    expect(html).toContain("اخر تحديث منذ :");
    expect(html).toContain("20/05/2026");
    expect(html).toContain("تسجيل الدخول برقم الجوال");
    expect(html).toContain("9665161561561");
    expect(html).toContain('href="/account/settings/security?dialog=password"');
    expect(html).toContain('href="/account/settings/security?dialog=phone"');
    expect(html).toContain('href="/account/settings/security?dialog=deactivate"');
    expect(render(<SecurityCards phone={null} passwordUpdatedAt={null} />)).toContain(
      "لم تُعيَّن كلمة مرور بعد",
    );
  });

  it("has the password dialog with the 'leave it empty' note", () => {
    const html = render(<PasswordDialog />);
    expect(html).toContain("تعديل كلمة المرور");
    expect(html).toContain("إذا لم تكن لديك كلمة مرور من قبل، اتركها فارغة");
    for (const id of ["oldPassword", "newPassword", "confirmPassword"]) {
      expect(html).toMatch(new RegExp(`id="password-${id}"[^>]*type="password"`));
    }
  });

  it("has the phone dialog without the business +966 box, and the deactivate dialog", () => {
    const phone = render(<MyPhoneDialog phone="0550000000" />);
    expect(phone).toContain("تعديل رقم الجوال");
    expect(phone).toContain("التالي");
    expect(phone).toContain("0550000000");
    expect(phone).not.toContain("+966");
    const off = render(<MyDeactivateDialog />);
    expect(off).toContain('role="alertdialog"');
    expect(off).toContain('data-confirm-deactivate="true"');
  });
});
