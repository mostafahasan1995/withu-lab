import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyTerms,
  parseTermsForm,
  termsBody,
  textOf,
  toEditorHtml,
  toTerms,
  TERMS_TEXT_MAX,
} from "./terms";
import { saveTermsAction } from "./terms-actions";
import { getTerms } from "./terms-data";

/** Fake backend of GET/POST /business/terms (same shape as properties-backend.test.ts). */
const backend = vi.hoisted(() => {
  const state = {
    get: { status: 200, data: null as unknown },
    post: { status: 201, body: null as unknown },
    sent: [] as { path: string; body: unknown }[],
    calls: 0,
  };
  const client = {
    GET: async () => {
      state.calls++;
      return state.get.status === 200
        ? { data: { success: true, message: "ok", data: state.get.data }, response: { ok: true } }
        : { data: { success: false }, response: { ok: false, status: state.get.status } };
    },
    POST: async (path: string, init: { body: unknown }) => {
      state.sent.push({ path, body: init.body });
      return state.post.status < 300
        ? {
            data: { success: true, message: "Data created successfully", data: init.body },
            error: undefined,
            response: { ok: true, status: state.post.status },
          }
        : {
            data: undefined,
            error: state.post.body,
            response: { ok: false, status: state.post.status },
          };
    },
  };
  return { state, client, session: { current: null as null | { actor: string } } };
});

vi.mock("@withu/auth", () => ({
  readSession: async () =>
    backend.session.current && { ...backend.session.current, accessToken: "t" },
}));
vi.mock("@/lib/auth", () => ({ api: () => backend.client, sessionConfig: () => ({}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

beforeEach(() => {
  backend.state.get = { status: 200, data: null };
  backend.state.post = { status: 201, body: null };
  backend.state.sent = [];
  backend.state.calls = 0;
  backend.session.current = { actor: "business" };
});

const saved = {
  id: "9b8d6c3e-6a43-4b9a-9d0e-2f0c4c1d2a10",
  insurance: 1,
  insurance_value: 120,
  conditions: "<p><strong>No</strong> smoking</p>",
  cancellation_policy: "Free until 3 days before",
  number_cancellation_days: 0,
  number_cancellation_days_value: 3,
};

function formOf(values: Record<string, string>): FormData {
  const form = new FormData();
  const all = {
    locale: "ar",
    insurance: "1",
    insuranceValue: "120",
    conditions: "<p>No smoking</p>",
    cancellationPolicy: "<p>Free until 3 days before</p>",
    cancellationDays: "1",
    cancellationDaysValue: "3",
    ...values,
  };
  for (const [k, v] of Object.entries(all)) form.set(k, v);
  return form;
}

describe("terms mapping", () => {
  it("reads the backend row; nothing saved yet is empty terms", () => {
    expect(toTerms(saved)).toEqual({
      insurance: true,
      insuranceValue: 120,
      conditions: "<p><strong>No</strong> smoking</p>",
      cancellationPolicy: "Free until 3 days before",
      cancellationDays: false,
      cancellationDaysValue: 3,
    });
    expect(toTerms(null)).toEqual(emptyTerms);
    expect(toTerms({ insurance: "1", insurance_value: -4 })).toMatchObject({
      insurance: true,
      insuranceValue: 0,
    });
  });

  it("counts the visible characters of HTML like the editor does", () => {
    expect(textOf("<p>a &amp; b</p><p>c<br>d</p>")).toBe("a & bc d");
    expect(textOf("<p>&#1576;&#x628;&nbsp;</p>")).toBe("بب ");
    expect(textOf("plain < text")).toBe("plain < text");
  });

  it("turns plain text of an older client into paragraphs, and keeps HTML", () => {
    expect(toEditorHtml("Line 1\nA & B")).toBe("<p>Line 1</p><p>A &amp; B</p>");
    expect(toEditorHtml("<p>x</p>")).toBe("<p>x</p>");
    expect(toEditorHtml("  ")).toBe("");
  });

  it("builds the POST body with both values", () => {
    expect(
      termsBody({
        ...emptyTerms,
        insurance: true,
        insuranceValue: 50,
        conditions: "<p>c</p>",
        cancellationPolicy: "<p>p</p>",
      }),
    ).toEqual({
      insurance: true,
      insurance_value: 50,
      conditions: "<p>c</p>",
      cancellation_policy: "<p>p</p>",
      number_cancellation_days: false,
      number_cancellation_days_value: 0,
    });
  });
});

describe("terms form rules", () => {
  it("accepts a valid form", () => {
    const parsed = parseTermsForm(formOf({}));
    expect(parsed).toMatchObject({
      ok: true,
      data: { insurance: true, insuranceValue: 120, cancellationDays: true },
    });
  });

  it("needs a value only while its switch is on; an empty value of an off switch is 0", () => {
    expect(parseTermsForm(formOf({ insuranceValue: "" }))).toMatchObject({
      ok: false,
      state: { fieldErrors: { insuranceValue: { code: "required" } } },
    });
    expect(
      parseTermsForm(formOf({ insurance: "0", insuranceValue: "", cancellationDays: "0" })),
    ).toMatchObject({ ok: true, data: { insurance: false, insuranceValue: 0 } });
  });

  it("refuses fractions, negatives, too big values and an unknown switch value", () => {
    const parsed = parseTermsForm(
      formOf({
        insuranceValue: "12.5",
        cancellationDaysValue: "-1",
        insurance: "yes",
      }),
    );
    expect(parsed).toMatchObject({
      ok: false,
      state: {
        error: "invalid",
        fieldErrors: {
          insurance: { code: "invalid" },
          insuranceValue: { code: "integer" },
          cancellationDaysValue: { code: "integer" },
        },
      },
    });
    expect(parseTermsForm(formOf({ insuranceValue: "99999999999" }))).toMatchObject({
      ok: false,
      state: { fieldErrors: { insuranceValue: { code: "max" } } },
    });
  });

  it("needs visible text in both texts, at most 2500 characters", () => {
    expect(parseTermsForm(formOf({ conditions: "<p></p>", cancellationPolicy: "" }))).toMatchObject(
      {
        ok: false,
        state: {
          fieldErrors: {
            conditions: { code: "required" },
            cancellationPolicy: { code: "required" },
          },
        },
      },
    );
    const full = `<p><strong>${"a".repeat(TERMS_TEXT_MAX)}</strong></p>`;
    expect(parseTermsForm(formOf({ conditions: full })).ok).toBe(true);
    expect(
      parseTermsForm(formOf({ conditions: `<p>${"a".repeat(TERMS_TEXT_MAX + 1)}</p>` })),
    ).toMatchObject({ ok: false, state: { fieldErrors: { conditions: { code: "too_long" } } } });
  });
});

describe("terms backend", () => {
  it("reads the owner's terms, an error state when it fails, nothing without a session", async () => {
    backend.state.get.data = saved;
    expect(await getTerms("ar")).toMatchObject({ state: "ok", terms: { insuranceValue: 120 } });
    backend.state.get.data = null;
    expect(await getTerms("ar")).toEqual({ state: "ok", terms: emptyTerms });
    backend.state.get.status = 500;
    expect(await getTerms("ar")).toEqual({ state: "error" });
    backend.session.current = { actor: "ordinary" };
    backend.state.calls = 0;
    expect(await getTerms("ar")).toEqual({ state: "error" });
    expect(backend.state.calls).toBe(0);
  });

  it("saves and goes back to the page with the saved notice", async () => {
    await expect(saveTermsAction({}, formOf({}))).rejects.toThrow(
      "redirect /ar/business/terms?saved=1",
    );
    expect(backend.state.sent).toEqual([
      {
        path: "/api/v1/business/terms",
        body: {
          insurance: true,
          insurance_value: 120,
          conditions: "<p>No smoking</p>",
          cancellation_policy: "<p>Free until 3 days before</p>",
          number_cancellation_days: true,
          number_cancellation_days_value: 3,
        },
      },
    ]);
  });

  it("does not call the backend with an invalid form and keeps the typed values", async () => {
    const state = await saveTermsAction({ seq: 1 }, formOf({ conditions: "<p> </p>" }));
    expect(state).toMatchObject({
      error: "invalid",
      seq: 2,
      values: { conditions: "<p> </p>", insuranceValue: "120" },
    });
    expect(backend.state.sent).toEqual([]);
  });

  it("shows the backend message of a 400 and asks to log in again on a 401", async () => {
    backend.state.post = {
      status: 400,
      body: { success: false, message: "The conditions field is required." },
    };
    expect(await saveTermsAction({}, formOf({}))).toMatchObject({
      error: "backend",
      message: "The conditions field is required.",
      values: { insurance: "1", insuranceValue: "120" },
    });
    backend.state.post = { status: 401, body: null };
    expect(await saveTermsAction({}, formOf({}))).toMatchObject({ error: "session" });
    backend.session.current = null;
    expect(await saveTermsAction({}, formOf({}))).toMatchObject({ error: "session" });
  });
});
