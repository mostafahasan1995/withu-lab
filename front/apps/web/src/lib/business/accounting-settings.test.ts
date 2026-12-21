import { describe, expect, it } from "vitest";
import {
  colorToHex,
  DEFAULT_COLOR,
  hexToColor,
  parseAccountingForm,
  toGeneral,
  toPayments,
} from "./accounting-settings";

describe("accounting settings colour", () => {
  it("reads the stored Flutter colour and the hex, and falls back to the default", () => {
    expect(colorToHex("0xFF5A409B")).toBe("#5A409B"); // style-lint-ignore (data)
    expect(colorToHex("#5a409b")).toBe("#5A409B"); // style-lint-ignore (data)
    expect(colorToHex(null)).toBe(DEFAULT_COLOR);
    expect(colorToHex("nonsense")).toBe(DEFAULT_COLOR);
  });

  it("writes the hex back as an opaque Flutter colour", () => {
    expect(hexToColor("#5A409B")).toBe("0xFF5A409B"); // style-lint-ignore (data)
    expect(hexToColor("#abcdef")).toBe("0xFFABCDEF"); // style-lint-ignore (data)
    expect(hexToColor("bad")).toBe("0xFF5A409B");
  });
});

describe("accounting settings mapping", () => {
  it("maps the general row, with defaults when it is empty", () => {
    expect(toGeneral(null)).toEqual({
      manager: "",
      color: DEFAULT_COLOR,
      signature: null,
      policy: "",
    });
    expect(
      toGeneral({
        accounting_manager: "Omar",
        document_header_footer_color: "0xFF111111",
        signature: "images/ERP/x.png",
        sales_and_return_policy: "<p>No returns</p>",
      }),
    ).toEqual({
      manager: "Omar",
      color: "#111111", // style-lint-ignore (data)
      signature: "images/ERP/x.png",
      policy: "<p>No returns</p>",
    });
  });

  it("maps payment methods with the selected account", () => {
    const rows = toPayments([
      {
        id: "11111111-1111-1111-1111-111111111111",
        payment_name: "Cash",
        account_tree: [
          {
            id: "22222222-2222-2222-2222-222222222222",
            name: "Main fund",
            code: "01.02.01.01",
            status: true,
          },
          {
            id: "33333333-3333-3333-3333-333333333333",
            name: "Bank",
            code: "01.02.02.01",
            status: false,
          },
        ],
      },
    ]);
    expect(rows).toHaveLength(1);
    const first = rows[0]!;
    expect(first.name).toBe("Cash");
    expect(first.accountId).toBe("22222222-2222-2222-2222-222222222222");
    expect(first.options).toHaveLength(2);
  });
});

describe("parseAccountingForm", () => {
  const form = (entries: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(entries)) f.set(k, v);
    return f;
  };

  it("parses the general fields and the chosen payment accounts", () => {
    const parsed = parseAccountingForm(
      form({
        accountingManager: "Lina",
        documentColor: "#222222", // style-lint-ignore (data)
        salesPolicy: "<p>Policy</p>",
        "account_11111111-1111-1111-1111-111111111111": "22222222-2222-2222-2222-222222222222",
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.general).toEqual({ manager: "Lina", color: "#222222", policy: "<p>Policy</p>" }); // style-lint-ignore (data)
    expect(parsed.payments).toEqual([
      {
        id: "11111111-1111-1111-1111-111111111111",
        account_id: "22222222-2222-2222-2222-222222222222",
      },
    ]);
  });

  it("rejects a bad colour", () => {
    const parsed = parseAccountingForm(
      form({ accountingManager: "", documentColor: "red", salesPolicy: "" }),
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.state.fieldErrors?.documentColor).toEqual({ code: "invalid" });
  });

  it("drops a payment select without a real account id", () => {
    const parsed = parseAccountingForm(
      form({
        accountingManager: "",
        documentColor: "#5A409B", // style-lint-ignore (data)
        salesPolicy: "",
        "account_11111111-1111-1111-1111-111111111111": "",
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.payments).toEqual([]);
  });
});
