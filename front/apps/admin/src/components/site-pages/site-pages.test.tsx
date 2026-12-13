import { describe, expect, it, vi } from "vitest";
import type { SitePage } from "@/lib/site-pages/types";
import { countOf, render } from "@/test/render";
import { ContactEditor, PolicyEditor } from "./editors";
import { DeleteItemDialog, ItemDialog } from "./item-dialogs";
import { GradientSwatch } from "./parts";
import { PolicyItems } from "./policy-items";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));

const FROM = "#281D3C"; // style-lint-ignore (data: the design's gradient)
const TO = "#644896"; // style-lint-ignore
const TEXT =
  "يُخصص هذا البند لشرح أغراض معالجة البيانات، وكيفية استخدامها لتقديم الخدمات وإدارة الحسابات والحجوزات.";

const page = (key: SitePage["key"], items = 3): SitePage => ({
  key,
  heroTitle: "تجربة واضحة.. وشروط شفافة",
  heroDescription: "اطّلع على الشروط التي تنظّم استخدام منصة WithU",
  heroBadge: "معك في كل خطوة · WithU",
  colorFrom: FROM,
  colorTo: TO,
  email: key === "contact" ? "Withu@info.sa" : "",
  phone: key === "contact" ? "+966 5523598444" : "",
  workingHours: key === "contact" ? "الأحد الى الخميس / 10:00 ص- 06:00 م" : "",
  items: Array.from({ length: items }, (_, i) => ({
    id: `00000000-0000-4000-8000-00000000000${i}`,
    title: i === 0 ? "استخدام المعلومات" : `بند ${i + 1}`,
    description: i === 2 ? "" : TEXT,
    position: i + 1,
  })),
});

describe("terms / privacy editor", () => {
  const html = render(<PolicyEditor initial={page("terms")} />);

  it("has the design's title, hero card and labels in Arabic", () => {
    expect(html).toContain("<h1");
    // The title once; the line under it says what the page holds (QA A4).
    expect(countOf(html, "الشروط والاحكام")).toBe(1);
    expect(html).toContain("الهيرو");
    for (const label of ["العنوان", "الوصف", "البادج", "لون الهيرو"]) {
      expect(html).toContain(`>${label}</label>`);
    }
    expect(html).toContain('value="تجربة واضحة.. وشروط شفافة"');
    expect(html).toContain('value="معك في كل خطوة · WithU"');
    // "Gradiant" in the design is a typo: Arabic shows تدرج.
    expect(html).toContain(">تدرج<");
    expect(html).not.toContain("Gradiant");
  });

  it("draws the gradient with SVG attributes, never an inline style", () => {
    expect(html).toContain(`stop-color="${FROM}"`);
    expect(html).toContain(`stop-color="${TO}"`);
    expect(html).not.toContain("style=");
  });

  it("has the toolbar: search, columns and add", () => {
    expect(html).toContain('placeholder="البحث باسم البند"');
    expect(html).toContain(">الأعمدة<");
    expect(html).toMatch(/data-add-item="true"[^>]*>.*اضافة/);
  });

  it("lists the clauses with handle, number, title, description and actions", () => {
    // The terms page's own card title (QA A3); the privacy page keeps بنود السياسة.
    expect(html).toContain(">بنود الشروط والأحكام<");
    expect(html).toContain(">توسيع الكل<");
    expect(html).toContain("اسحب البنود لتغيير ترتيبها.");
    expect(countOf(html, "data-item-row=")).toBe(3);
    expect(countOf(html, "data-drag-handle=")).toBe(3);
    expect(html).toContain(">01<");
    expect(html).toContain(">03<");
    expect(html).toContain(">استخدام المعلومات<");
    expect(countOf(html, 'data-action="edit"')).toBe(3);
    expect(countOf(html, 'data-action="delete"')).toBe(3);
    expect(html).toContain('aria-label="تعديل «استخدام المعلومات»"');
    // Two-line description until "عرض الوصف"; a clause without text has no toggle.
    expect(countOf(html, "line-clamp-2")).toBe(2);
    expect(countOf(html, ">عرض الوصف<")).toBe(2);
  });

  it("never repeats an element id", () => {
    for (const markup of [html, render(<ContactEditor initial={page("contact")} />)]) {
      const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
      expect(ids.length).toBeGreaterThan(5);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("has no save bar until a field changes", () => {
    expect(html).not.toContain("data-save-bar");
  });

  it("shows the empty state without clauses", () => {
    const empty = render(<PolicyEditor initial={page("privacy", 0)} />);
    expect(countOf(empty, "سياسة الخصوصية")).toBe(2);
    expect(empty).toContain("data-items-empty");
    expect(empty).toContain("لا توجد بنود بعد");
  });

  it("titles the terms clauses as terms, with a short description under the page title (QA A3, A4)", () => {
    const terms = render(<PolicyEditor initial={page("terms")} />);
    expect(terms).toContain(">بنود الشروط والأحكام<");
    expect(terms).not.toContain(">بنود السياسة<");
    expect(terms).toContain(">الشروط والاحكام</h1>");
    expect(terms).toContain("نص الشروط والأحكام الذي يظهر للزوار في الموقع، وبنودها بالترتيب.");
    expect(countOf(terms, ">الشروط والاحكام<")).toBe(1);
  });

  it("is in English too", () => {
    const en = render(<PolicyEditor initial={page("terms")} />, "en");
    expect(en).toContain("Terms and conditions");
    expect(en).toContain(">Gradient<");
    expect(en).toContain('placeholder="Search by clause title"');
    expect(en).toContain(">Expand all<");
  });
});

describe("the clause list", () => {
  const items = page("terms").items;
  const base = {
    page: "terms" as const,
    items,
    columns: { number: true, description: true },
    busy: false,
    onReorder: () => {},
    onEdit: () => {},
    onDelete: () => {},
  };

  it("filters by title and stops dragging while searching", () => {
    const html = render(<PolicyItems {...base} query="المعلومات" />);
    expect(countOf(html, "data-item-row=")).toBe(1);
    expect(html).toContain("امسح البحث لتغيير ترتيب البنود.");
    expect(html).toContain('draggable="false"');
    // The clause keeps its own number.
    expect(html).toContain(">01<");
  });

  it("says when nothing matches", () => {
    const html = render(<PolicyItems {...base} query="الدفع" />);
    expect(html).toContain("لا توجد بنود باسم «الدفع».");
  });

  it("hides the number and the description columns", () => {
    const html = render(
      <PolicyItems {...base} query="" columns={{ number: false, description: false }} />,
    );
    expect(html).not.toContain("data-item-number");
    expect(html).not.toContain("data-item-description");
    expect(countOf(html, 'draggable="true"')).toBe(3);
  });
});

describe("dialogs", () => {
  it("add and edit a clause", () => {
    const add = render(
      <ItemDialog item={null} pending={false} errors={{}} onSubmit={() => {}} onClose={() => {}} />,
    );
    expect(add).toContain('role="dialog"');
    expect(add).toContain(">إضافة بند<");
    expect(add).toContain(">عنوان البند</label>");
    expect(add).toContain(">وصف البند</label>");
    expect(add).toContain(">حفظ<");
    expect(add).toContain(">إلغاء<");

    const edit = render(
      <ItemDialog
        item={page("terms").items[0] ?? null}
        pending={false}
        errors={{ title: { key: "required" } }}
        onSubmit={() => {}}
        onClose={() => {}}
      />,
    );
    expect(edit).toContain(">تعديل البند<");
    expect(edit).toContain('value="استخدام المعلومات"');
    expect(edit).toContain("هذا الحقل مطلوب.");
    expect(edit).toContain('aria-invalid="true"');
  });

  it("confirms a delete like the banners and bookings designs", () => {
    const html = render(
      <DeleteItemDialog pending={false} onConfirm={() => {}} onClose={() => {}} />,
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-describedby="item-delete-body"');
    expect(html).toContain("هل أنت متأكد من حذف البند؟");
    expect(html).toContain(
      'id="item-delete-body" class="text-xs text-muted-foreground">لا يمكنك استعادة البند بعد حذفه!<',
    );
    expect(html).toMatch(/data-confirm-delete="true"[^>]*>تأكيد</);
    expect(html).toMatch(/id="item-delete-cancel"[^>]*>إلغاء</);
    expect(html).toContain('aria-label="إغلاق"');

    const en = render(
      <DeleteItemDialog pending={false} onConfirm={() => {}} onClose={() => {}} />,
      "en",
    );
    expect(en).toContain("Are you sure you want to delete this clause?");
    expect(en).toContain("You can&#x27;t restore the clause after deleting it!");
    expect(en).toMatch(/data-confirm-delete="true"[^>]*>Confirm</);
    expect(en).toMatch(/id="item-delete-cancel"[^>]*>Cancel</);
  });
});

describe("contact us editor", () => {
  const html = render(<ContactEditor initial={page("contact")} />);

  it("has the hero and the information card", () => {
    // The title once, then what the page holds (QA A4).
    expect(countOf(html, ">تواصل معنا</h1>")).toBe(1);
    expect(html).toContain("نص صفحة تواصل معنا وبيانات التواصل التي يراها الزوار.");
    expect(html).toContain("الهيرو");
    expect(html).toContain(">المعلومات<");
    for (const label of ["البريد الالكتروني", "رقم الجوال", "أوقات العمل"]) {
      expect(html).toContain(`>${label}</label>`);
    }
    expect(html).toContain('value="Withu@info.sa"');
    expect(html).toContain('value="+966 5523598444"');
    expect(html).toContain('type="email"');
    expect(html).toContain('type="tel"');
    expect(html).not.toContain("بنود السياسة");
  });

  it("has a placeholder in every field (QA A2)", () => {
    const empty = render(
      <ContactEditor
        initial={{
          ...page("contact"),
          heroTitle: "",
          heroDescription: "",
          heroBadge: "",
          email: "",
          phone: "",
          workingHours: "",
        }}
      />,
    );
    for (const placeholder of [
      "اكتب عنوان الصفحة",
      "اكتب وصفًا قصيرًا يظهر تحت العنوان",
      "مثال: معك في كل خطوة",
      "support@example.com",
      "05XXXXXXXX",
      "مثال: الأحد - الخميس، 9 ص - 5 م",
    ]) {
      expect(empty).toContain(`placeholder="${placeholder}"`);
    }
  });
});

describe("gradient swatch", () => {
  it("references its own gradient id", () => {
    const html = render(<GradientSwatch from={FROM} to={TO} />);
    const id = /<linearGradient id="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`fill="url(#${id})"`);
  });
});
