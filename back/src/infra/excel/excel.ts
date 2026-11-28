import ExcelJS from 'exceljs';

export interface ExcelColumn {
  header: string;
  /** Key of the row object shown in this column. */
  key: string;
  width?: number;
}

export interface ExportOptions {
  sheetName: string;
  columns: ExcelColumn[];
  rows: Record<string, unknown>[];
  /** Optional title in the first row (the old exports had one above the headings). */
  title?: string;
  /** Right-to-left sheet, for Arabic reports. */
  rtl?: boolean;
}

const DEFAULT_WIDTH = 20;

/** Rows to an xlsx file: optional title, a bold heading row, then one line per row. */
export async function exportRows(options: ExportOptions): Promise<Buffer> {
  const { sheetName, columns, rows, title, rtl } = options;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ rightToLeft: rtl ?? false }],
  });
  sheet.columns = columns.map(({ key, width }) => ({
    key,
    width: width ?? DEFAULT_WIDTH,
  }));

  if (title) {
    sheet.addRow([title]).font = { bold: true, size: 14 };
    sheet.mergeCells(1, 1, 1, Math.max(columns.length, 1));
  }
  sheet.addRow(columns.map((column) => column.header)).font = { bold: true };
  rows.forEach((row) => sheet.addRow(columns.map(({ key }) => row[key])));

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export interface ReadOptions {
  /** 1-based row that holds the headings. Default 1; use 2 for files with a title row. */
  headingRow?: number;
  /** 1-based sheet number. Default 1. */
  sheet?: number;
}

/** Reads an uploaded xlsx into objects keyed by the heading texts. Blank rows are skipped. */
export async function readRows(
  source: Buffer,
  options: ReadOptions = {},
): Promise<Record<string, unknown>[]> {
  const { headingRow = 1, sheet = 1 } = options;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(source as unknown as ArrayBuffer);
  const worksheet = workbook.worksheets[sheet - 1];
  if (!worksheet) {
    return [];
  }

  const headings: string[] = [];
  worksheet.getRow(headingRow).eachCell((cell, column) => {
    const text = plainValue(cell.value);
    headings[column] =
      typeof text === 'string' || typeof text === 'number'
        ? String(text).trim()
        : '';
  });

  const rows: Record<string, unknown>[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber <= headingRow) {
      return;
    }
    const item: Record<string, unknown> = {};
    headings.forEach((heading, column) => {
      const value = plainValue(row.getCell(column).value);
      if (heading) {
        item[heading] = value;
      }
    });
    if (Object.values(item).some((value) => value !== null)) {
      rows.push(item);
    }
  });
  return rows;
}

/** Cell value without ExcelJS wrappers (formula results, rich text, hyperlinks). */
function plainValue(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'object' && !(value instanceof Date)) {
    if ('result' in value) return plainValue(value.result as ExcelJS.CellValue);
    if ('richText' in value)
      return value.richText.map((part) => part.text).join('');
    if ('text' in value) return value.text;
    if ('error' in value) return null;
  }
  return value;
}
