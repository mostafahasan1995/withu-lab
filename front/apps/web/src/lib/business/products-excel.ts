/**
 * The products Excel import/export of the toolbar. Export is a GET download handled by the
 * same-origin route (app/[locale]/business/products/export); import is the server action below.
 */

/** Spreadsheet types the import accepts (plus the `.xlsx` / `.xls` extensions). */
export const EXCEL_TYPES = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
] as const;
export const EXCEL_ACCEPT = ".xlsx,.xls";
export const EXCEL_MAX_BYTES = 5 * 1024 * 1024;

export type ExcelErrorCode = "required" | "type" | "size";

/** The first broken rule of a picked import file, or null. */
export function excelProblem(file: File | null): ExcelErrorCode | null {
  if (!file || file.size === 0) return "required";
  const name = file.name.toLowerCase();
  const okName = name.endsWith(".xlsx") || name.endsWith(".xls");
  const okType = (EXCEL_TYPES as readonly string[]).includes(file.type) || file.type === "";
  if (!okName && !okType) return "type";
  if (file.size > EXCEL_MAX_BYTES) return "size";
  return null;
}
