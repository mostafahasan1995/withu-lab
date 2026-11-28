"use server";

import {
  adminLogin,
  employeeLogin,
  endSession,
  safeRedirectPath,
  startSession,
  type AuthErrorCode,
} from "@withu/auth";
import { defaultLocale, isLocale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { z } from "zod";
import { api, sessionConfig } from "./auth";

export type LoginState = { error?: AuthErrorCode; identifier?: string };

const loginForm = z.object({
  locale: z.string(),
  next: z.string().optional(),
  identifier: z.string().trim().min(1).max(255),
  password: z.string().min(1).max(255),
});

/**
 * One form for both staff kinds: an identifier with `@` is an admin email
 * (`admin/login`), anything else an employee name (`employees/login`).
 */
export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = loginForm.safeParse(Object.fromEntries(form));
  const raw = form.get("identifier");
  const identifier = typeof raw === "string" ? raw : undefined;
  if (!parsed.success) return { error: "invalid_input", identifier };

  const { identifier: id, password, next } = parsed.data;
  const locale = isLocale(parsed.data.locale) ? parsed.data.locale : defaultLocale;
  const client = api(locale);
  const result = id.includes("@")
    ? await adminLogin(client, { email: id, password })
    : await employeeLogin(client, { employee_name: id, password });
  if (!result.ok) return { error: result.code, identifier };

  const login = result.data;
  if (login.actor !== "admin" && login.actor !== "employee") return { error: "unavailable" };
  await startSession(sessionConfig(), { ...login, actor: login.actor });
  redirect(safeRedirectPath(next, `/${locale}`));
}

/** Admin and employee tokens have no backend logout route: dropping the cookie ends the session. */
export async function logoutAction(form: FormData): Promise<void> {
  const raw = form.get("locale");
  const locale = isLocale(raw) ? raw : defaultLocale;
  await endSession(sessionConfig());
  redirect(`/${locale}/login`);
}
