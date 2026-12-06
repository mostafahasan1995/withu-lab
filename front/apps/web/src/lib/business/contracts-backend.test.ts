import { beforeEach, describe, expect, it, vi } from "vitest";
import { backendContract, CONTRACT_2_ID, CONTRACT_ID } from "@/test/business-contracts";
import { noContractFilters } from "./contracts";
import {
  deleteContractAction,
  saveContractAction,
  toggleContractAction,
} from "./contracts-actions";
import { getContract, getContracts } from "./contracts-data";

/**
 * Fake backend: reads answer from `routes` (data, or an HTTP status), writes from `writes`;
 * every write is recorded with its body.
 */
const backend = vi.hoisted(() => {
  const state = {
    routes: {} as Record<string, unknown>,
    writes: {} as Record<string, { status: number; body?: unknown } | { data: unknown }>,
    sent: [] as { method: string; path: string; body: unknown }[],
  };
  const ok = (data: unknown) => ({
    data: { success: true, message: "ok", data },
    error: undefined,
    response: { ok: true, status: 200 },
  });
  const failed = (status: number, body: unknown = { success: false }) => ({
    data: undefined,
    error: body,
    response: { ok: false, status },
  });
  const answer = (method: string, path: string, body: unknown) => {
    state.sent.push({ method, path, body });
    const hit = state.writes[`${method} ${path}`];
    if (!hit) return failed(500);
    return "data" in hit ? ok(hit.data) : failed(hit.status, hit.body);
  };
  const client = {
    GET: async (path: string) => {
      const hit = state.routes[path];
      if (hit === undefined || typeof hit === "number") {
        return { data: { success: false }, response: { ok: false, status: hit ?? 500 } };
      }
      return { data: { success: true, message: "ok", data: hit }, response: { ok: true } };
    },
    POST: async (path: string, init: { body: unknown }) => answer("POST", path, init.body),
    PUT: async (path: string, init: { body: unknown }) => answer("PUT", path, init.body),
    DELETE: async (path: string, init: { params: { path: { id: string } } }) =>
      answer("DELETE", path.replace("{id}", init.params.path.id), undefined),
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

const C = "/api/v1/business/contract";

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return form;
}

const valid = {
  locale: "ar",
  name: "  عقد جديد ",
  description: "عقد جديد مخصص للاختبار",
  content: '<p onclick="x()" style="color:red">نص <b>العقد</b></p><script>alert(1)</script>',
};

beforeEach(() => {
  backend.state.routes = {};
  backend.state.writes = {};
  backend.state.sent = [];
  backend.session.current = { actor: "business" };
});

describe("reading contracts", () => {
  it("lists the owner's contracts newest first, with the tab and search done here", async () => {
    backend.state.routes[C] = [
      backendContract({ id: CONTRACT_ID, unique_id: "1", created_at: "2026-11-01T00:00:00Z" }),
      backendContract({
        id: CONTRACT_2_ID,
        unique_id: "2",
        active: false,
        created_at: "2026-11-02T00:00:00Z",
      }),
    ];
    const all = await getContracts("ar", noContractFilters);
    expect(all.state === "ok" && all.rows.map((r) => r.number)).toEqual(["2", "1"]);
    const inactive = await getContracts("ar", { ...noContractFilters, status: "inactive" });
    expect(inactive).toMatchObject({ state: "ok", total: 1, rows: [{ id: CONTRACT_2_ID }] });
    const search = await getContracts("ar", { ...noContractFilters, search: "#1" });
    expect(search).toMatchObject({ state: "ok", total: 1, rows: [{ id: CONTRACT_ID }] });
  });

  it("answers the error state when the backend fails or there is no business session", async () => {
    expect(await getContracts("ar", noContractFilters)).toEqual({ state: "error" });
    backend.state.routes[C] = [];
    backend.session.current = { actor: "user" };
    expect(await getContracts("ar", noContractFilters)).toEqual({ state: "error" });
  });

  it("reads one contract; another owner's (404) or a bad id is not found", async () => {
    backend.state.routes[`${C}/${CONTRACT_ID}`] = backendContract();
    expect(await getContract("ar", CONTRACT_ID)).toMatchObject({
      state: "ok",
      contract: { id: CONTRACT_ID, name: "سالم السالم" },
    });
    backend.state.routes[`${C}/${CONTRACT_2_ID}`] = 404;
    expect(await getContract("ar", CONTRACT_2_ID)).toEqual({ state: "not_found" });
    expect(await getContract("ar", "../etc")).toEqual({ state: "not_found" });
    backend.state.routes[`${C}/${CONTRACT_2_ID}`] = 500;
    expect(await getContract("en", CONTRACT_2_ID)).toEqual({ state: "error" });
  });
});

describe("saving a contract", () => {
  it("adds an active contract with trimmed fields and the cleaned text", async () => {
    backend.state.writes[`POST ${C}/add`] = { data: backendContract() };
    await expect(saveContractAction({}, formOf(valid))).rejects.toThrow(
      "redirect /ar/business/contracts?notice=created",
    );
    expect(backend.state.sent).toEqual([
      {
        method: "POST",
        path: `${C}/add`,
        body: {
          name: "عقد جديد",
          description: "عقد جديد مخصص للاختبار",
          content: "<p>نص <strong>العقد</strong></p>",
          active: true,
        },
      },
    ]);
  });

  it("updates name, description and text only (the status stays)", async () => {
    backend.state.writes[`POST ${C}/update/${CONTRACT_ID}`] = { data: backendContract() };
    await expect(
      saveContractAction({}, formOf({ ...valid, locale: "en", contractId: CONTRACT_ID })),
    ).rejects.toThrow("redirect /en/business/contracts?notice=updated");
    expect(backend.state.sent[0]?.body).toEqual({
      name: "عقد جديد",
      description: "عقد جديد مخصص للاختبار",
      content: "<p>نص <strong>العقد</strong></p>",
    });
  });

  it("checks the fields first and keeps the typed values", async () => {
    const state = await saveContractAction(
      { seq: 4 },
      formOf({ locale: "ar", name: " ", description: "x".repeat(256), content: "<p><br></p>" }),
    );
    expect(state).toMatchObject({
      error: "invalid",
      fieldErrors: {
        name: { code: "required" },
        description: { code: "too_long" },
        content: { code: "required" },
      },
      values: { name: " ", content: "<p><br></p>" },
      seq: 5,
    });
    expect(backend.state.sent).toEqual([]);
  });

  it("shows the backend's 422 texts next to their fields", async () => {
    backend.state.writes[`POST ${C}/add`] = {
      status: 422,
      body: { message: "invalid", errors: { name: ["Please enter the name"], other: ["Oops"] } },
    };
    const state = await saveContractAction({}, formOf(valid));
    expect(state).toMatchObject({
      error: "backend",
      fieldErrors: { name: { text: "Please enter the name" } },
      message: "Oops",
    });
  });

  it("answers not found for another owner's contract, and session without a business login", async () => {
    backend.state.writes[`POST ${C}/update/${CONTRACT_2_ID}`] = { status: 404 };
    expect(
      await saveContractAction({}, formOf({ ...valid, contractId: CONTRACT_2_ID })),
    ).toMatchObject({ error: "not_found" });
    expect(
      await saveContractAction({}, formOf({ ...valid, contractId: "not-a-uuid" })),
    ).toMatchObject({ error: "not_found" });
    backend.session.current = null;
    expect(await saveContractAction({}, formOf(valid))).toMatchObject({ error: "session" });
  });
});

describe("the list's status switch and delete dialog", () => {
  const back = `/business/contracts?status=active&page=2&delete=${CONTRACT_ID}`;

  it("saves the new status and comes back to the same list", async () => {
    backend.state.writes[`POST ${C}/update/${CONTRACT_ID}`] = { data: backendContract() };
    await expect(
      toggleContractAction(
        formOf({
          locale: "ar",
          contractId: CONTRACT_ID,
          active: "0",
          back: "/business/contracts?status=active",
        }),
      ),
    ).rejects.toThrow("redirect /ar/business/contracts?status=active");
    expect(backend.state.sent).toEqual([
      { method: "POST", path: `${C}/update/${CONTRACT_ID}`, body: { active: false } },
    ]);
  });

  it("says so when the status could not be saved", async () => {
    await expect(
      toggleContractAction(formOf({ locale: "en", contractId: CONTRACT_ID, active: "1", back })),
    ).rejects.toThrow("redirect /en/business/contracts?status=active&page=2&notice=update_failed");
    await expect(
      toggleContractAction(formOf({ locale: "en", contractId: CONTRACT_ID, active: "yes", back })),
    ).rejects.toThrow("notice=update_failed");
  });

  it("deletes and comes back with a notice; never redirects off the list", async () => {
    backend.state.writes[`DELETE ${C}/${CONTRACT_ID}`] = { data: backendContract() };
    await expect(
      deleteContractAction(formOf({ locale: "ar", contractId: CONTRACT_ID, back })),
    ).rejects.toThrow("redirect /ar/business/contracts?status=active&page=2&notice=deleted");
    expect(backend.state.sent).toEqual([
      { method: "DELETE", path: `${C}/${CONTRACT_ID}`, body: undefined },
    ]);
    backend.state.writes[`DELETE ${C}/${CONTRACT_2_ID}`] = { status: 404 };
    await expect(
      deleteContractAction(
        formOf({ locale: "ar", contractId: CONTRACT_2_ID, back: "https://evil.example/" }),
      ),
    ).rejects.toThrow("redirect /ar/business/contracts?notice=delete_failed");
  });
});
