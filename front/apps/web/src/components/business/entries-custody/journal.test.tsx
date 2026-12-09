import { describe, expect, it, vi } from "vitest";
import {
  ecHref,
  ecListQuery,
  filtersOfEcHref,
  noEcFilters,
  parseEcDialog,
  parseEcFilters,
  type EcPage,
} from "@/lib/business/entries-custody";
import {
  accountOptionsOf,
  costCenterOptionsOf,
  toJournalRow,
  type JournalRow,
} from "@/lib/business/entries-custody-rows";
import {
  checkJournal,
  halalasOf,
  journalFieldOf,
  journalTotals,
  journalValuesOf,
  newJournalValues,
  sentLineIndexes,
} from "@/lib/business/journal-form";
import { promoPageOf } from "@/lib/business/promos";
import { pageOf } from "@/test/business-pricing";
import { countOf, render } from "@/test/render";
import { JournalForm } from "./journal-form";
import { JournalListView } from "./journal-list";
import { EcSubPageHeader } from "./list-parts";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/journal-actions", () => ({
  saveJournalAction: async () => ({}),
  deleteJournalAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ENTRY_ID = "7a1c0a62-1b0f-4e1a-8f63-2f4b8f0d7a21";
const CASH = "8b1c0a62-1b0f-4e1a-8f63-2f4b8f0d7a22";
const REVENUE = "9c1c0a62-1b0f-4e1a-8f63-2f4b8f0d7a23";
const CENTER = "ad1c0a62-1b0f-4e1a-8f63-2f4b8f0d7a24";
/** The readable number of the fixtures (written apart: "#" + 6 digits reads as a colour). */
const NUMBER = "000010";

const backendEntry = (over: Record<string, unknown> = {}) => ({
  id: ENTRY_ID,
  unique_id: NUMBER,
  description: "النقدية في الخزينة",
  date: "2026-04-24",
  amount: "10.00",
  lines_count: 2,
  file: null,
  ...over,
});

const listOf = (rows: unknown[], over: Record<string, unknown> = {}) =>
  promoPageOf(pageOf(rows, over), toJournalRow) as EcPage<JournalRow>;

const tree = [
  {
    id: "c01c0a62-1b0f-4e1a-8f63-2f4b8f0d7a25",
    name: "الأصول",
    code: "01",
    children: [{ id: CASH, name: "النقدية في الخزينة", code: "01.02.01.01", children: [] }],
  },
  { id: REVENUE, name: "إيرادات تأجير", code: "04.01.01.01", children: [] },
];
const accounts = accountOptionsOf(tree);
const costCenters = costCenterOptionsOf([{ id: CENTER, name: "الفرع", code: "CC-1" }]);
const known = {
  accounts: new Set(accounts.filter((a) => a.leaf).map((a) => a.id)),
  costCenters: new Set(costCenters.map((c) => c.id)),
};

describe("journal entries URL state", () => {
  it("parses and writes the filters, the delete dialog and the notice", () => {
    const f = parseEcFilters("journalEntries", {
      search: " #10 ",
      hide: "lines,bogus,date",
      page: "2",
    });
    expect(f).toEqual({ search: "#10", hide: ["date", "lines"], page: 2 });
    expect(ecHref("journalEntries", f, { notice: "deleted" })).toBe(
      "/business/accounting/journal-entries?search=%2310&hide=date%2Clines&page=2&notice=deleted",
    );
    expect(ecListQuery(f)).toBe("page=2&per_page=10&search=10");
    expect(parseEcDialog("journalEntries", { delete: ENTRY_ID })).toEqual({
      type: "delete",
      id: ENTRY_ID,
    });
    expect(parseEcDialog("journalEntries", { add: "1" })).toBeNull();
    expect(filtersOfEcHref("journalEntries", "https://evil.example/?page=3")).toEqual(noEcFilters);
    expect(
      filtersOfEcHref("journalEntries", "/business/accounting/journal-entries?page=3").page,
    ).toBe(3);
  });

  it("maps the backend rows and the lookups", () => {
    expect(toJournalRow(backendEntry())).toEqual({
      id: ENTRY_ID,
      number: NUMBER,
      description: "النقدية في الخزينة",
      date: "2026-04-24",
      lines: 2,
      amount: 10,
    });
    expect(toJournalRow({})).toBeNull();
    expect(accounts.map((a) => [a.code, a.depth, a.leaf])).toEqual([
      ["01", 0, false],
      ["01.02.01.01", 1, true],
      ["04.01.01.01", 0, true],
    ]);
    expect(costCenterOptionsOf({ data: [{ id: CENTER, name: "x" }] })).toEqual([
      { id: CENTER, name: "x", code: null },
    ]);
  });
});

describe("journal entry form rules", () => {
  const form = (lines: string[][], extra: Record<string, string> = {}) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(extra)) data.set(key, value);
    for (const [account = "", debit = "", credit = "", center = "", comment = ""] of lines) {
      data.append("account", account);
      data.append("debit", debit);
      data.append("credit", credit);
      data.append("costCenter", center);
      data.append("comment", comment);
    }
    return journalValuesOf(data);
  };

  it("counts amounts in halalas", () => {
    expect(halalasOf("10.5")).toBe(1050);
    expect(halalasOf("")).toBe(0);
    expect(halalasOf("1.234")).toBeNull();
    expect(halalasOf("-1")).toBeNull();
    expect(journalTotals(newJournalValues().lines)).toEqual({ debit: 0, credit: 0 });
  });

  it("builds the multipart body of the used lines (empty lines are dropped)", () => {
    const values = form(
      [
        [CASH, "10", "", CENTER, "نقداً"],
        ["", "", ""],
        [REVENUE, "", "10"],
      ],
      { date: "2026-04-24", description: " سداد " },
    );
    const checked = checkJournal(values, null, known);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(Object.fromEntries(checked.body.entries())).toEqual({
      type: "manual",
      date: "2026-04-24",
      description: "سداد",
      "lines[0][account_tree_id]": CASH,
      "lines[0][debit]": "10",
      "lines[0][credit]": "0",
      "lines[0][comment]": "نقداً",
      "lines[0][cost_center_id]": CENTER,
      "lines[1][account_tree_id]": REVENUE,
      "lines[1][debit]": "0",
      "lines[1][credit]": "10",
    });
    expect(sentLineIndexes(values)).toEqual([0, 2]);
    expect(journalFieldOf("lines.1.credit", [0, 2])).toBe("lines.2.credit");
    expect(journalFieldOf("lines.0.account_tree_id", [0, 2])).toBe("lines.0.account");
    expect(journalFieldOf("date", [])).toBe("date");
    expect(journalFieldOf("lines", [])).toBe("lines");
  });

  it("reports missing date, unknown accounts, bad amounts and an unbalanced entry", () => {
    const checked = checkJournal(
      form([
        ["", "5", ""],
        ["c01c0a62-1b0f-4e1a-8f63-2f4b8f0d7aff", "", "x"],
        [CASH, "", "", "", "note"],
      ]),
      null,
      known,
    );
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.fieldErrors).toEqual({
      date: { code: "required" },
      "lines.0.account": { code: "required" },
      "lines.1.account": { code: "account" },
      "lines.1.credit": { code: "number" },
      "lines.2.debit": { code: "lineAmount" },
      lines: { code: "balance" },
    });
    // A parent account (it has sub-accounts) is refused like an unknown one.
    const parent = checkJournal(
      form(
        [
          ["c01c0a62-1b0f-4e1a-8f63-2f4b8f0d7a25", "5", ""],
          [REVENUE, "", "5"],
        ],
        { date: "2026-04-24" },
      ),
      null,
      known,
    );
    expect(parent.ok ? null : parent.fieldErrors).toEqual({
      "lines.0.account": { code: "account" },
    });
    const one = checkJournal(form([[CASH, "5", ""]], { date: "2026-04-24" }), null, known);
    expect(one.ok ? null : one.fieldErrors.lines).toEqual({ code: "lines" });
  });

  it("checks the attachment type and size", () => {
    const values = form(
      [
        [CASH, "1", ""],
        [REVENUE, "", "1"],
      ],
      { date: "2026-04-24" },
    );
    const exe = new File(["x"], "virus.exe");
    const bad = checkJournal(values, exe, known);
    expect(bad.ok ? null : bad.fieldErrors.file).toEqual({ code: "file" });
    const pdf = new File(["%PDF"], "receipt.pdf", { type: "application/pdf" });
    const ok = checkJournal(values, pdf, known);
    expect(ok.ok && ok.body.get("file") instanceof File).toBe(true);
  });
});

describe("manual journal entries list (design 00)", () => {
  const view = (props: Partial<React.ComponentProps<typeof JournalListView>> = {}, locale?: "en") =>
    render(
      <JournalListView
        result={{ state: "ok", ...listOf([backendEntry(), backendEntry({ id: CASH })]) }}
        filters={noEcFilters}
        notice={null}
        deleteId={null}
        {...props}
      />,
      locale,
    );

  it("shows the title, toolbar, the columns of the design and a delete button per row", () => {
    const html = view();
    expect(html).toContain("القيود اليدوية");
    for (const head of ["المعرف", "الوصف", "التاريخ", "عدد أسطر القيد", "مجموع الدائن/المدين"]) {
      expect(html).toContain(head);
    }
    expect(countOf(html, "data-row=")).toBe(2);
    expect(html).toContain(`#${NUMBER}`);
    expect(html).toContain("10.00 SAR");
    expect(html).toContain('href="/business/accounting/journal-entries/new"');
    expect(html).toContain(`href="/business/accounting/journal-entries?delete=${ENTRY_ID}"`);
    expect(html).toContain('data-dropdown="export"');
    expect(html).toContain("عرض 2 من أصل 2 قيد");
    expect(html).not.toContain("style=");
  });

  it("hides chosen columns, shows the empty, filtered and error states", () => {
    const hidden = view({ filters: { ...noEcFilters, hide: ["lines", "amount"] } });
    expect(hidden).not.toContain('data-cell="lines"');
    expect(hidden).toContain('data-cell="description"');
    const empty = view({ result: { state: "ok", ...listOf([]) } });
    expect(empty).toContain('data-state="empty"');
    expect(empty).toContain("لا توجد قيود يدوية بعد");
    const filtered = view({
      result: { state: "ok", ...listOf([]) },
      filters: { ...noEcFilters, search: "x" },
    });
    expect(filtered).toContain("مسح البحث");
    const error = view({ result: { state: "error" } });
    expect(error).toContain('role="alert"');
    expect(error).not.toContain("data-ec-table");
  });

  it("opens the delete dialog and shows notices", () => {
    const html = view({ deleteId: ENTRY_ID, notice: "deleted" });
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("هل أنت متأكد من حذف القيد؟");
    expect(html).toContain(`name="id" value="${ENTRY_ID}"`);
    expect(html).toContain('data-notice="deleted"');
    expect(view({ notice: "delete_failed" })).toContain('role="alert"');
  });

  it("renders in English", () => {
    const html = view({}, "en");
    expect(html).toContain("Manual entries");
    expect(html).toContain("Total credit/debit");
  });
});

describe("add manual journal entry (design 01)", () => {
  it("draws the entry details, three lines with selects, totals and the buttons", () => {
    const html = render(
      <>
        <EcSubPageHeader kind="journalEntries" title="اضافة قيد" />
        <JournalForm accounts={accounts} costCenters={costCenters} />
      </>,
    );
    expect(html).toContain("بيانات القيد");
    expect(html).toContain("القيود اليدوية");
    expect(html).toContain('name="description"');
    expect(html).toContain('type="date"');
    expect(html).toContain('name="file"');
    expect(html).toContain("لم يتم اختيار ملف");
    expect(countOf(html, "data-line=")).toBe(3);
    expect(countOf(html, 'name="account"')).toBe(3);
    expect(countOf(html, 'name="costCenter"')).toBe(3);
    expect(html).toContain("01.02.01.01 - النقدية في الخزينة");
    // A parent account shows the tree but cannot be chosen; sub-accounts can.
    expect(countOf(html, 'disabled="" data-leaf="false"')).toBe(3);
    expect(countOf(html, 'data-leaf="true"')).toBe(6);
    expect(html).toContain("CC-1 - الفرع");
    expect(html).toContain("3 أسطر");
    expect(html).toContain('data-total="debit"');
    expect(html).toContain("0.00");
    expect(html).toContain("إضافة المزيد");
    expect(html).toContain("حفظ");
    expect(html).toContain('href="/business/accounting/journal-entries"');
    expect(html).not.toContain("style=");
  });
});
