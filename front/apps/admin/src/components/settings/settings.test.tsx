import { describe, expect, it, vi } from "vitest";
import type { Banner } from "@/lib/settings/banners";
import type { FooterInfo } from "@/lib/settings/footer";
import { countOf, render } from "@/test/render";
import { BannerDialog } from "./banner-dialog";
import { BannersList } from "./banners-list";
import { ConfirmDeleteDialog } from "./confirm-dialog";
import { FooterInfoCard } from "./footer-info";
import { SettingsNotice } from "./notice";
import { SettingsPageHeader } from "./page-header";
import { SocialDialog } from "./social-dialog";
import { SocialList } from "./social-list";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/settings/banners-actions", () => ({
  saveBannerAction: async () => ({}),
  deleteBannerAction: async () => ({}),
  rankBannersAction: async () => ({ ok: true }),
}));
vi.mock("@/lib/settings/footer-actions", () => ({
  saveDescriptionAction: async () => ({}),
  saveLogoAction: async () => ({}),
  deleteLogoAction: async () => ({}),
  saveSocialAction: async () => ({}),
  deleteSocialAction: async () => ({}),
}));

const A = "6f1c1a52-0d7e-4d0b-9d8f-2b7f0f0c1a11";
const B = "8a2b3c4d-1e2f-4a5b-8c6d-7e8f9a0b1c2d";
const C = "0b9c8d7e-6f5a-4b3c-9d2e-1f0a9b8c7d6e";
const banner = (id: string, title: string, slider: number): Banner => ({
  id,
  title,
  description: "استكشف تجارب السفر",
  buttonText: "عرض الاقامات",
  link: "https://withu.test/stays",
  image: `/media/images/Banner/${title}.jpg`,
  slider,
});
const rows = [banner(A, "لحظات", 1), banner(B, "بحر", 1), banner(C, "جبل", 2)];

/** The opening tag of the first <a> whose href is exactly `href` (`&` written as `&amp;`). */
function linkTag(html: string, href: string): string {
  const at = html.indexOf(`href="${href.replaceAll("&", "&amp;")}"`);
  if (at === -1) return "";
  const start = html.lastIndexOf("<a", at);
  return html.slice(start, html.indexOf(">", at) + 1);
}

describe("banners list (design banners-s)", () => {
  const html = render(<BannersList rows={rows} total={3} q="" />);

  it("shows the card title, the count, the drag hint and the footer line in Arabic", () => {
    expect(html).toContain(">البنرات</h2>");
    expect(html).toContain("3 بنرات");
    expect(html).toContain("اسحب العناصر لتغيير ترتيب ظهورها");
    expect(html).toContain("عرض 3 من أصل 3 بنرات");
  });

  it("lists every banner in order: number, handle, image, texts, slider chip, edit and delete", () => {
    expect(countOf(html, "data-banner-row=")).toBe(3);
    expect(html.indexOf(A)).toBeLessThan(html.indexOf(B));
    for (const order of ["01", "02", "03"]) expect(html).toContain(`>${order}</span>`);
    expect(countOf(html, "data-drag-handle=")).toBe(3);
    expect(html).toContain('src="/media/images/Banner/لحظات.jpg"');
    expect(html).toContain(">البنر 1</span>");
    expect(html).toContain(">البنر 2</span>");
    expect(linkTag(html, `/settings/banners?edit=${A}`)).toContain('aria-label="تعديل لحظات"');
    expect(linkTag(html, `/settings/banners?delete=${C}`)).toContain('aria-label="حذف جبل"');
    expect(html).not.toContain("aria-disabled");
    expect(html).not.toContain("style=");
  });

  it("does not reorder a searched list and says how to", () => {
    const searched = render(<BannersList rows={[rows[1]!]} total={3} q="بحر" />);
    expect(searched).toContain("امسح البحث لتغيير ترتيب الظهور");
    expect(searched).toContain('aria-disabled="true"');
    expect(searched).toContain("عرض 1 من أصل 3 بنرات");
    expect(searched).toContain(`href="/settings/banners?q=%D8%A8%D8%AD%D8%B1&amp;edit=${B}"`);
  });

  it("has empty states with and without a search", () => {
    expect(render(<BannersList rows={[]} total={0} q="" />)).toContain("لا توجد بنرات بعد");
    const none = render(<BannersList rows={[]} total={3} q="x" />);
    expect(none).toContain("لا توجد بنرات تطابق البحث");
    expect(linkTag(none, "/settings/banners")).toContain("href");
  });

  it("shows a title with the site's stars and line break as one plain line", () => {
    const starred = banner(A, "مكانك المفضل\nقد يكون *أقرب مما تتخيل.*", 1);
    const plain = render(<BannersList rows={[starred]} total={1} q="" />);
    expect(plain).toContain(">مكانك المفضل قد يكون أقرب مما تتخيل.</p>");
    expect(plain).toContain('aria-label="تعديل مكانك المفضل قد يكون أقرب مما تتخيل."');
  });

  it("renders in English", () => {
    const en = render(<BannersList rows={rows} total={3} q="" />, "en");
    expect(en).toContain("3 banners");
    expect(en).toContain("Showing 3 of 3 banners");
    expect(en).toContain(">Banner 2</span>");
  });
});

describe("banner dialogs (designs -3, -1, -2)", () => {
  it("adds: the design's fields, placeholders, drop zone and buttons", () => {
    const html = render(<BannerDialog banner={null} closeHref="/settings/banners" />);
    expect(html).toContain('data-dialog="banner-form"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("اضافة بنر");
    expect(html).toContain("اضافة بيانات البنر");
    for (const label of ["رقم البنر", "العنوان", "الوصف", "نص الزر", "رابط الزر", "صورة"]) {
      expect(html).toContain(`>${label}</label>`);
    }
    for (const placeholder of ["ادخل العنوان", "ادخل الوصف", "ادخل نص الزر", "ادخل الرابط"]) {
      expect(html).toContain(`placeholder="${placeholder}"`);
    }
    expect(html).toMatch(/<option value="1"[^>]*>1<\/option><option value="2"[^>]*>2<\/option>/);
    expect(html).toContain("أضف صورة البنر");
    expect(html).toContain("اسحب الصورة هنا أو اخترها من جهازك");
    expect(html).toContain("اختيار صورة");
    expect(html).toContain("JPG, PNG, WEBP · 10 MB");
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(html).toContain(">اضافة</button>");
    expect(html).toContain(">إلغاء</a>");
    expect(html).not.toContain("تُحفظ التعديلات بعد التأكيد");
    expect(html).not.toContain("style=");
  });

  it("edits: values filled, the image with change and remove, the note", () => {
    const html = render(<BannerDialog banner={rows[2]!} closeHref="/settings/banners" />);
    expect(html).toContain(">تعديل</h2>");
    expect(html).toContain("تعديل بيانات البنر");
    expect(html).toContain(">جبل</textarea>");
    expect(html).toContain('value="https://withu.test/stays"');
    expect(html).toMatch(/<option value="2" selected="">2<\/option>/);
    expect(html).toContain('<input type="hidden" name="id" value="' + C + '"/>');
    expect(html).toContain('data-image-preview="true"');
    expect(html).toContain('src="/media/images/Banner/جبل.jpg"');
    expect(html).toContain('aria-label="تغيير الصورة"');
    expect(html).toContain('aria-label="حذف الصورة"');
    expect(html).toContain(">حفظ التغييرات</button>");
    expect(html).toContain("تُحفظ التعديلات بعد التأكيد");
  });

  it("takes the title in a one-line field that grows to its second line", () => {
    const add = render(<BannerDialog banner={null} closeHref="/settings/banners" />);
    expect(add).toMatch(
      /<textarea id="banner-title" name="title" rows="1"[^>]*placeholder="ادخل العنوان"/,
    );
    const two = banner(B, "مكانك المفضل\nقد يكون *أقرب*", 1);
    const edit = render(<BannerDialog banner={two} closeHref="/settings/banners" />);
    expect(edit).toMatch(
      /<textarea id="banner-title" name="title" rows="2"[^>]*>مكانك المفضل\nقد يكون \*أقرب\*<\/textarea>/,
    );
  });

  it("asks before deleting", () => {
    const html = render(
      <ConfirmDeleteDialog
        name="banner-delete"
        title="هل أنت متأكد من حذف البنر؟"
        body="لا يمكنك استعادة البنر بعد حذفه!"
        closeHref="/settings/banners"
        action={async () => ({})}
        fields={{ id: A, back: "/settings/banners" }}
      />,
    );
    expect(html).toContain('data-dialog="banner-delete"');
    expect(html).toContain("هل أنت متأكد من حذف البنر؟");
    expect(html).toContain("لا يمكنك استعادة البنر بعد حذفه!");
    expect(html).toContain(">تأكيد</button>");
    expect(html).toContain(">إلغاء</a>");
    expect(html).toContain(`name="id" value="${A}"`);
  });
});

describe("footer page (design admin-footer)", () => {
  const footer: FooterInfo = {
    id: A,
    description: "اكتشف المكان الذي يشبهك.",
    logo: "/media/images/SettingsSection/Footer/logo.svg",
    socials: [
      { id: B, name: "Facebook", url: "https://facebook.com/withu", icon: "/media/f.png" },
      { id: C, name: "instagram", url: "https://instagram.com/withu", icon: null },
    ],
  };

  it("shows the description and the logo with change and delete", () => {
    const html = render(<FooterInfoCard footer={footer} />);
    expect(html).toContain(">المعلومات</h2>");
    expect(html).toContain(">وصف</label>");
    expect(html).toContain("اكتشف المكان الذي يشبهك.</textarea>");
    expect(html).toContain(">اللوغو</span>");
    expect(html).toContain("PNG / JPG / SVG");
    expect(html).toContain("تغيير الصورة");
    expect(html).toContain('accept="image/png,image/jpeg,image/svg+xml"');
    expect(linkTag(html, "/settings/footer?deleteLogo=1")).toContain('aria-label="حذف اللوغو"');
    expect(html).toContain('<input type="hidden" name="footerId" value="' + A + '"/>');
    // Save and cancel only show once the text changes.
    expect(html).not.toContain('data-action="save-description"');
  });

  it("works before the site has a footer", () => {
    const html = render(<FooterInfoCard footer={{ ...footer, id: null, logo: null }} />);
    expect(html).toContain('data-footer-logo="none"');
    expect(html).toContain("اختيار صورة");
    expect(html).not.toContain("deleteLogo=1");
    expect(html).toContain('name="footerId" value=""');
  });

  it("lists the social links with edit and delete, and adds one", () => {
    const html = render(<SocialList socials={footer.socials} />);
    expect(html).toContain("وسائل التواصل الاجتماعي");
    expect(countOf(html, "data-social-row=")).toBe(2);
    expect(html).toContain(">Facebook</a>");
    expect(html).toContain(">instagram</a>");
    expect(linkTag(html, "/settings/footer?social=new")).toContain('data-action="add-social"');
    expect(linkTag(html, `/settings/footer?social=${B}`)).toContain('aria-label="تعديل Facebook"');
    expect(linkTag(html, `/settings/footer?deleteSocial=${C}`)).toContain(
      'aria-label="حذف instagram"',
    );
    expect(render(<SocialList socials={[]} />)).toContain("لا توجد وسائل تواصل بعد");
  });

  it("adds and edits a social link in the banner dialog's frame", () => {
    const add = render(<SocialDialog social={null} footerId={A} closeHref="/settings/footer" />);
    expect(add).toContain("اضافة وسيلة تواصل");
    for (const label of ["الاسم", "الرابط", "الأيقونة"]) expect(add).toContain(`>${label}</label>`);
    expect(add).toContain(">اضافة</button>");
    const edit = render(
      <SocialDialog social={footer.socials[0]!} footerId={A} closeHref="/settings/footer" />,
    );
    expect(edit).toContain('value="Facebook"');
    expect(edit).toContain('value="https://facebook.com/withu"');
    expect(edit).toContain('src="/media/f.png"');
    expect(edit).toContain(">حفظ التغييرات</button>");
    expect(edit).toContain("تُحفظ التعديلات بعد التأكيد");
  });
});

describe("page pieces", () => {
  it("titles the page like the design and shows a notice", () => {
    const header = render(<SettingsPageHeader page="banners" />);
    expect(header).toContain(">البنرات</h1>");
    // Not the title again (QA A4): what the page holds.
    expect(header).not.toContain(">البنرات</p>");
    expect(header).toContain("صور البنرات التي تظهر في الصفحة الرئيسية للموقع وروابطها.");
    const notice = render(
      <SettingsNotice text="تمت إضافة البنر" closeHref="/settings/banners" closeLabel="إغلاق" />,
    );
    expect(notice).toContain('role="status"');
    expect(notice).toContain("تمت إضافة البنر");
  });
});
