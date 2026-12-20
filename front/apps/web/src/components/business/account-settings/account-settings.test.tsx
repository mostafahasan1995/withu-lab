import { describe, expect, it, vi } from "vitest";
import type { AccountProfile } from "@/lib/business/account-settings";
import { render } from "@/test/render";
import { BrandingForm } from "./branding-form";
import { LocationForm } from "./location-form";
import { NotificationsInfo } from "./notifications";
import { PersonalEditDialog, PersonalInfo } from "./personal-info";
import { DeactivateDialog, DeactivateLink, PhoneDialog, SecurityCard } from "./security";
import { SettingsHeader, SettingsNoticeBanner } from "./settings-parts";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/account-settings-actions", () => ({
  phoneChangeAction: async () => ({}),
  deactivateAccountAction: async () => {},
  saveLocationAction: async () => ({}),
  saveBrandingAction: async () => ({}),
  savePersonalAction: async () => ({}),
}));

const companyProfile: AccountProfile = {
  phone: "966558484844",
  email: "vaqljubuna@mailinator.com",
  address: {
    country: null,
    neighborhood: null,
    street: null,
    buildingNum: null,
    postalCode: null,
    subNumber: null,
  },
  logo: null,
  seal: null,
  username: "محمد احمد",
  typeAccount: "company",
  companyName: "منتجع أريج",
  commercialRegistrationNo: "4030666666",
  taxNumber: "3125478654125473",
  about: "نستقبلكم منذ 2015، ونسعى لتقديم تجربة إقامة مريحة لضيوفنا.",
  identityType: "identity",
  identityResidence: "10654666666",
  image: null,
  city: "جدة",
};

describe("login and security (design 00)", () => {
  it("shows the login phone with the update link and the deactivate button", () => {
    const html = render(
      <>
        <SettingsHeader page="security" />
        <SecurityCard phone="9665161561561" />
        <DeactivateLink />
      </>,
    );
    expect(html).toContain("تسجيل الدخول والامان");
    expect(html).toContain("تسجيل الدخول برقم الجوال");
    expect(html).toContain("رقم الجوال");
    expect(html).toContain("9665161561561");
    expect(html).toContain('href="/business/settings/security?dialog=phone"');
    expect(html).toContain("تحديث");
    expect(html).toContain('href="/business/settings/security?dialog=deactivate"');
    expect(html).toContain("تعطيل الحساب");
    expect(html).not.toContain("style=");
  });

  it("opens the phone dialog on its first step", () => {
    const html = render(<PhoneDialog phone="966551234567" />);
    expect(html).toContain("تحديث رقم الجوال");
    expect(html).toContain('data-phone-step="phone"');
    expect(html).toContain('name="intent" value="send"');
    expect(html).toContain('name="phone"');
    expect(html).toContain("+966");
    expect(html).toContain("966551234567");
    expect(html).toContain("إرسال الرمز");
  });

  it("asks before deactivating", () => {
    const html = render(<DeactivateDialog />);
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("هل أنت متأكد من تعطيل الحساب؟");
    expect(html).toContain('data-confirm-deactivate="true"');
    expect(render(<SettingsNoticeBanner notice="deactivate_failed" />)).toContain('role="alert"');
  });
});

describe("site info (design 01)", () => {
  it("shows the national address logo and its six fields, filled", () => {
    const html = render(
      <LocationForm
        initial={{
          country: "السعودية",
          neighborhood: "الحي",
          street: "الرياض، حي الورود",
          buildingNum: "12",
          postalCode: "12121212",
          subNumber: "0550610400",
        }}
      />,
    );
    expect(html).toContain('src="/business/national-address.webp"');
    for (const label of [
      "البلد",
      "الحي",
      "الشارع",
      "رقم المبنى",
      "الرمز البريدي",
      "الرقم الفرعي",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('value="الرياض، حي الورود"');
    expect(html).toContain('value="0550610400"');
    expect(html).toContain("حفظ");
    expect(html).not.toContain("style=");
  });
});

describe("stamp and logo (design 02)", () => {
  it("shows two picker zones, the saved image, and save", () => {
    const html = render(
      <BrandingForm current={{ seal: null, logo: "/media/images/Business/Logo/a.png" }} />,
    );
    expect(html).toContain("ختم وشعار المنشأة");
    expect(html).toContain("الختم");
    expect(html).toContain("الشعار");
    expect(html).toContain("اختر الملف من جهازك");
    expect(html).toContain("استعراض الملفات");
    expect(html).toContain('name="seal"');
    expect(html).toContain('name="logo"');
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(html).toContain('src="/media/images/Business/Logo/a.png"');
    expect(html).toContain('data-branding-preview="saved"');
    expect(html).not.toContain("style=");
  });
});

describe("notifications (design 03)", () => {
  it("lists the channels and masks the phone", () => {
    const html = render(
      <NotificationsInfo phone="966551233357" securityHref="/business/settings/security" />,
    );
    for (const text of [
      "نشاط الحساب",
      "نشاط المسكن",
      "البريد الإلكتروني ورسالة نصية قصيرة",
      "التذكيرات",
      "رسائل الضيف والمضيف",
      "الرسائل",
      "+966 ** *** 3357",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("Airbnb");
    expect(html).toContain("With U");
    // "التذكيرات" once (QA B19); the SMS note sends to the page where the phone changes.
    expect(html.match(/التذكيرات/g)).toHaveLength(1);
    expect(html).not.toContain("المعلومات الشخصية");
    expect(html).toMatch(
      /<a [^>]*href="\/business\/settings\/security"[^>]*>تسجيل الدخول والامان<\/a>/,
    );
    expect(html).not.toMatch(/role="switch"|type="checkbox"/);
  });

  it("renders in English, with the user area's security page", () => {
    const html = render(
      <NotificationsInfo phone={null} securityHref="/account/settings/security" />,
      "en",
    );
    expect(html).toContain("Account activity");
    expect(html).toContain('href="/account/settings/security"');
    expect(html).toContain("Login and security</a> page.");
  });
});

describe("personal information (design business-account)", () => {
  it("shows the profile card, account data and the about card for a company", () => {
    const html = render(<PersonalInfo profile={companyProfile} />);
    expect(html).toContain('data-page="business-personal"');
    // Edit button opens the modal (?dialog=edit).
    expect(html).toContain('href="/business/settings/personal?dialog=edit"');
    expect(html).toContain("تعديل المعلومات");
    // Profile card: name, the account-type badge and the contact rows.
    expect(html).toContain("محمد احمد");
    expect(html).toMatch(/data-field="typeAccountBadge"[^>]*>شركة</);
    expect(html).toMatch(/data-field="email"[^>]*>vaqljubuna@mailinator\.com</);
    expect(html).toMatch(/data-field="phone"[^>]*>\+966 558484844</);
    expect(html).toMatch(/data-field="city"[^>]*>جدة</);
    // Account data: identity and establishment.
    expect(html).toContain("بيانات الحساب");
    expect(html).toContain("معلومات الهوية");
    expect(html).toContain("بيانات المنشأة");
    expect(html).toMatch(/data-field="identityType"[^>]*>الهوية</);
    expect(html).toMatch(/data-field="identityResidence"[^>]*>10654666666</);
    expect(html).toMatch(/data-field="companyName"[^>]*>منتجع أريج</);
    expect(html).toMatch(/data-field="commercialRegistrationNo"[^>]*>4030666666</);
    expect(html).toMatch(/data-field="taxNumber"[^>]*>3125478654125473</);
    expect(html).toContain("نبذة");
    expect(html).toContain("نستقبلكم منذ 2015");
    expect(html).not.toContain("style=");
  });

  it("shows the business badge for a sole business account", () => {
    const html = render(
      <PersonalInfo profile={{ ...companyProfile, typeAccount: "business", image: null }} />,
    );
    expect(html).toMatch(/data-field="typeAccountBadge"[^>]*>أعمال</);
    expect(html).toContain('data-field="avatar-placeholder"');
  });

  it("renders the edit modal with the fields, selects and the read-only phone and city", () => {
    const html = render(<PersonalEditDialog profile={companyProfile} />);
    expect(html).toContain('data-dialog="edit"');
    expect(html).toContain("تعديل المعلومات");
    expect(html).toContain('data-personal-form="edit"');
    // Editable fields, prefilled.
    expect(html).toContain('id="personal-username"');
    expect(html).toContain('value="محمد احمد"');
    expect(html).toContain('id="personal-companyName"');
    expect(html).toContain('id="personal-taxNumber"');
    expect(html).toContain('name="image"');
    expect(html).toContain("تغيير الصورة");
    // Selects with the two options each.
    expect(html).toMatch(/<select[^>]*id="personal-identityType"/);
    expect(html).toMatch(/<select[^>]*id="personal-typeAccount"/);
    // Read-only phone and city (للعرض فقط).
    expect(html).toContain("(للعرض فقط)");
    expect(html).toContain('data-field="phone-readonly"');
    expect(html).toContain('data-field="city-readonly"');
    expect(html).toContain('data-save-personal="true"');
    expect(html).not.toContain("style=");
  });
});
