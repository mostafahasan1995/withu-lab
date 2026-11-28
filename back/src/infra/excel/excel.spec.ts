import ExcelJS from 'exceljs';
import { exportRows, readRows } from './excel';

const columns = [
  { header: 'Name', key: 'name' },
  { header: 'Amount', key: 'amount', width: 10 },
];

describe('excel helpers', () => {
  it('exports rows and reads them back by heading', async () => {
    const file = await exportRows({
      sheetName: 'Items',
      columns,
      rows: [
        { name: 'Chair', amount: 12.5 },
        { name: 'مكتب', amount: 3 },
      ],
    });

    await expect(readRows(file)).resolves.toEqual([
      { Name: 'Chair', Amount: 12.5 },
      { Name: 'مكتب', Amount: 3 },
    ]);
  });

  it('writes the title row and reads files that have one', async () => {
    const file = await exportRows({
      sheetName: 'Bills',
      title: 'Purchase invoices',
      columns,
      rows: [{ name: 'Lamp', amount: 1 }],
      rtl: true,
    });

    const sheet = (await load(file)).getWorksheet('Bills');
    expect(sheet?.getCell('A1').value).toBe('Purchase invoices');
    expect(sheet?.views[0]).toMatchObject({ rightToLeft: true });
    await expect(readRows(file, { headingRow: 2 })).resolves.toEqual([
      { Name: 'Lamp', Amount: 1 },
    ]);
  });

  it('skips blank rows and unwraps formulas and rich text', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('S');
    sheet.addRow(['Name', 'Total']);
    sheet.addRow([
      { richText: [{ text: 'Ta' }, { text: 'ble' }] },
      { formula: 'A1', result: 7 },
    ]);
    sheet.addRow([null, null]);
    sheet.addRow(['Desk', 2]);
    const file = Buffer.from(await workbook.xlsx.writeBuffer());

    await expect(readRows(file)).resolves.toEqual([
      { Name: 'Table', Total: 7 },
      { Name: 'Desk', Total: 2 },
    ]);
  });

  it('returns no rows for a missing sheet', async () => {
    const file = await exportRows({ sheetName: 'A', columns, rows: [] });

    await expect(readRows(file, { sheet: 3 })).resolves.toEqual([]);
  });
});

async function load(file: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(file as unknown as ArrayBuffer);
  return workbook;
}
