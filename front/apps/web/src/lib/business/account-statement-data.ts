import "server-only";
import type { Locale } from "@withu/i18n";
import {
  ACCOUNT_STATEMENT_API,
  statementDataOf,
  statementQuery,
  type StatementFilters,
  type StatementResult,
} from "./account-statement";
import { businessClient, getData } from "./data";

/**
 * The owner's account statement, read with the signed-in owner's token (routes in
 * ./account-statement.ts). Read-only: there are no writes on this screen.
 */
export async function getAccountStatement(
  locale: Locale,
  f: StatementFilters,
): Promise<StatementResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, ACCOUNT_STATEMENT_API, statementQuery(f));
  const parsed = result.ok ? statementDataOf(result.data) : null;
  return parsed ? { state: "ok", ...parsed } : { state: "error" };
}
