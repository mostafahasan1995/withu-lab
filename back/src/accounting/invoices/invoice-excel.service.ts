import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { money } from '../../common/money';
import { exportRows, readRows } from '../../infra/excel';
import { PrismaService } from '../../prisma/prisma.service';
import { formatDateOnly, toDateOnly } from '../common/validators';
import type { XlsxFile } from '../common/xlsx-response';

const STATUSES = ['approved', 'partially_paid', 'paid'] as const;
type Status = (typeof STATUSES)[number];

/** Headings of the old purchase invoices sheet (title row, then these). */
const COLUMNS = [
  { key: 'unique_id', header: 'الرقم المرجعي', width: 25 },
  { key: 'invoice_number', header: 'رقم الفاتورة', width: 25 },
  { key: 'supplier_name', header: 'اسم المورد', width: 30 },
  { key: 'due_date', header: 'تاريخ الاستحقاق', width: 25 },
  { key: 'release_date', header: 'تاريخ الإصدار', width: 25 },
  { key: 'total_balance', header: 'المبلغ الإجمالي', width: 20 },
  { key: 'remaining_balance', header: 'الرصيد المتبقي', width: 20 },
  { key: 'status', header: 'الحالة', width: 15 },
];

/** Excel export and import of purchase invoices. */
@Injectable()
export class InvoiceExcelService {
  constructor(private readonly prisma: PrismaService) {}

  /** The business' purchase invoices (the old export listed every business' invoices). */
  async exportInvoices(userId: string): Promise<XlsxFile> {
    const invoices = await this.prisma.accountingInvoice.findMany({
      where: { userId, type: 'purchase', deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const buffer = await exportRows({
      sheetName: 'فواتير المشتريات',
      title: 'فواتير المشتريات',
      rtl: true,
      columns: COLUMNS,
      rows: invoices.map((invoice) => ({
        unique_id: invoice.uniqueId,
        invoice_number: invoice.invoiceNumber,
        supplier_name: invoice.supplierName,
        due_date: formatDateOnly(invoice.dueDate),
        release_date: formatDateOnly(invoice.releaseDate),
        total_balance: invoice.totalBalance.toFixed(2),
        remaining_balance: invoice.remainingBalance.toFixed(2),
        status: invoice.status,
      })),
    });
    return { name: 'فاتورة مشتريات.xlsx', buffer };
  }

  /** Empty sheet with a supplier drop-down (rows 2 to 100). */
  async exportTemplate(userId: string): Promise<XlsxFile> {
    const suppliers = await this.prisma.supplier.findMany({
      where: { userId, deletedAt: null },
      select: { name: true },
    });
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sheet1');
    sheet.getRow(1).values = ['ID', 'Supplier'];
    const list = `"${suppliers.map((supplier) => supplier.name).join(',')}"`;
    for (let row = 2; row <= 100; row++) {
      sheet.getCell(`B${row}`).dataValidation = {
        type: 'list',
        allowBlank: false,
        showErrorMessage: true,
        formulae: [list],
      };
    }
    return {
      // The typo in the name (a Latin "o") is the old file name.
      name: 'فاتورة مشترياoت.xlsx',
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
    };
  }

  /** Creates one invoice per row (the sheet has a title row and a heading row). */
  async importInvoices(userId: string, source: Buffer): Promise<void> {
    const rows = (await readRows(source, { headingRow: 2 })).map((row) =>
      Object.values(row),
    );
    const suppliers = await this.prisma.supplier.findMany({
      where: { userId, deletedAt: null },
      select: { id: true, name: true },
    });
    const data = rows.flatMap((cells) => {
      const dueDate = this.date(cells[3]);
      const releaseDate = this.date(cells[4]);
      const number = this.text(cells[1]);
      const name = this.text(cells[2]);
      if (!number || !dueDate || !releaseDate) return [];
      const status = STATUSES.includes(cells[7] as Status)
        ? (cells[7] as Status)
        : 'approved';
      return [
        {
          userId,
          invoiceNumber: number,
          supplierName: name,
          supplierId: suppliers.find((supplier) => supplier.name === name)?.id,
          dueDate,
          releaseDate,
          totalBalance: money(this.text(cells[5]) ?? 0),
          remainingBalance: money(this.text(cells[6]) ?? 0),
          status,
        },
      ];
    });
    await this.prisma.accountingInvoice.createMany({ data });
  }

  private text(value: unknown): string | null {
    return typeof value === 'string' || typeof value === 'number'
      ? String(value).trim() || null
      : null;
  }

  private date(value: unknown): Date | null {
    if (value instanceof Date) return toDateOnly(value);
    const text = this.text(value);
    return text && !Number.isNaN(Date.parse(text)) ? toDateOnly(text) : null;
  }
}
