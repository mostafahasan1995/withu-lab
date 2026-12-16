import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { BrandingForm } from "./branding-form";
import { LocationForm } from "./location-form";
import { NotificationsInfo } from "./notifications";
import { DeactivateDialog, DeactivateLink, PhoneDialog, SecurityCard } from "./security";
import { SettingsHeader, SettingsNoticeBanner } from "./settings-parts";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/account-settings-actions", () => ({
  phoneChangeAction: async () => ({}),
  deactivateAccountAction: async () => {},
  saveLocationAction: async () => ({}),
  saveBrandingAction: async () => ({}),
}));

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
