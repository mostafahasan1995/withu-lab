import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { money } from '../../common/money';
import { Prisma } from '../../generated/prisma/client';
import { exportRows, readRows } from '../../infra/excel';
import { PrismaService } from '../../prisma/prisma.service';
import { sortByCode } from './account-codes';
import { ImportRow, KnownAccount, prepareImport } from './account-import';
import type { XlsxFile } from '../common/xlsx-response';
import type { Lang } from './account-tree.service';

const FIRST_DATA_ROW = 4;
const HEADINGS: Record<Lang, string[]> = {
  ar: [
    'الكود',
    'اسم الحساب ',
    'الوصف ',
    'الرصيد',
    'أمكانية الدفع والتحصيل',
    'اسم النوع ',
  ],
  en: [
    'Code',
    'Account Name ',
    'Description ',
    'Balance',
    'Payment and Collection Capability',
    'Type Name ',
  ],
};
const TEMPLATE_HEADINGS: Record<Lang, string[]> = {
  ar: [
    'الحساب الرئيسي',
    'نوع الحساب',
    'اسم الحساب (عربي)',
    'اسم الحساب (إنجليزي)',
    'الوصف (عربي)',
    'الوصف (إنجليزي)',
    'توافر الحساب الرئيسي',
    'عدد الحسابات المسموح إنشاؤها',
    'الحساب',
    'نوع الحساب',
  ],
  en: [
    'Parent Account',
    'Type Account',
    'Account Name (Arabic)',
    'Account Name (English)',
    'Description (Arabic)',
    'Description (English)',
    'Parent Account Exists',
    'Allowed Child Accounts Count',
    'Account',
    'AccountType',
  ],
};
const MAIN_ACCOUNT_TYPES: Record<Lang, string[]> = {
  ar: ['الأصول', 'الالتزامات', 'المصاريف', 'حقوق الملاك', 'الايرادات'],
  en: ['Assets', 'Liabilities', 'Expenses', 'Owner’s Equity', 'Revenues'],
};
/** Cells the template fills with a formula; they read as these texts when left untouched. */
const PLACEHOLDER =
  /^=?IF\(A\d+ <> "", "(الاسم مطلوب|Name is required|نوع افتراضي|Default Type)", ""\)$|^(الاسم مطلوب|Name is required)$/;

const VISIBLE = (userId: string): Prisma.AccountTreeWhereInput => ({
  OR: [{ userId }, { userId: null }],
  deletedAt: null,
});

/** Chart of accounts as Excel: the tree, an input template and the import of a filled template. */
@Injectable()
export class AccountTreeExcelService {
  constructor(private readonly prisma: PrismaService) {}

  async exportTree(userId: string, lang: Lang): Promise<XlsxFile> {
    const accounts = await this.prisma.accountTree.findMany({
      where: VISIBLE(userId),
      include: {
        types: {
          where: { mainType: true },
          include: { accountTypeTree: true },
        },
      },
    });
    const yes = lang === 'ar' ? 'نعم' : 'Yes';
    const no = lang === 'ar' ? 'لا' : 'No';
    const rows = sortByCode(accounts).map((account) => {
      const type = account.types[0]?.accountTypeTree;
      return {
        code: account.code,
        name: lang === 'ar' ? account.nameAr : account.nameEn,
        description:
          lang === 'ar' ? account.descriptionAr : account.descriptionEn,
        balance: account.balance.toFixed(2),
        can_receive_and_pay: account.canReceiveAndPay ? yes : no,
        type_name: type && (lang === 'ar' ? type.nameAr : type.nameEn),
      };
    });
    const buffer = await exportRows({
      sheetName: lang === 'en' ? 'Chart of Accounts' : 'شجرة الحسابات',
      title: lang === 'en' ? 'Chart of Accounts' : 'شجرة الحسابات',
      rtl: lang === 'ar',
      columns: [
        'code',
        'name',
        'description',
        'balance',
        'can_receive_and_pay',
        'type_name',
      ].map((key, index) => ({
        key,
        header: HEADINGS[lang][index],
        width: key === 'description' ? 60 : 30,
      })),
      rows,
    });
    return {
      name: `${lang === 'en' ? 'Chart of accounts' : 'شجرة الحسابات'}.xlsx`,
      buffer,
    };
  }

  /** The input sheet: parent drop-down, type drop-down and `rows` empty lines to fill. */
  async exportTemplate(
    userId: string,
    lang: Lang,
    rows: number,
  ): Promise<XlsxFile> {
    const accounts = await this.prisma.accountTree.findMany({
      where: { ...VISIBLE(userId), canReceiveAndPay: false },
      include: {
        types: { include: { accountTypeTree: true } },
        children: { where: { ...VISIBLE(userId), canReceiveAndPay: false } },
      },
    });
    const name = (row: { nameAr: string; nameEn: string }) =>
      lang === 'ar' ? row.nameAr : row.nameEn;
    const parents = sortByCode([
      {
        code: '0',
        label: lang === 'ar' ? 'حساب رئيسي' : 'Main Account',
        types: MAIN_ACCOUNT_TYPES[lang],
        free: lang === 'ar' ? 'غير محدود' : 'Unlimited',
      },
      ...accounts.map((account) => {
        const multi = account.types.length > 1;
        const shown = account.types.filter((link) => link.mainType !== multi);
        return {
          code: account.code,
          label: name(account),
          types:
            account.position < 3
              ? shown.flatMap((link) =>
                  link.accountTypeTree ? [name(link.accountTypeTree)] : [],
                )
              : [],
          free: 99 - account.children.length,
        };
      }),
    ]);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(lang === 'ar' ? 'نموذج' : 'Template', {
      views: [{ rightToLeft: lang === 'ar' }],
    });
    sheet.getRow(3).values = TEMPLATE_HEADINGS[lang];
    sheet.getRow(3).font = { bold: true };
    sheet.getCell('A1').value =
      lang === 'ar'
        ? 'مرحبًا بك في نموذج استيراد الحسابات. يُرجى ملء الحقول بدقة واتباع التعليمات. يجب الالتزام بالحد المسموح لعدد الحسابات الفرعية لكل حساب رئيسي.'
        : 'Welcome to the Account Import Template. Please fill in the fields carefully and follow the instructions. Ensure adherence to the allowed number of sub-accounts for each main account.';
    sheet.mergeCells('A1:J1');
    sheet.getCell('A2').value =
      lang === 'ar' ? 'معلومات الحساب' : 'Account Details';
    sheet.mergeCells('A2:F2');
    sheet.getColumn('A').width = 40;

    // Columns G-H: parents and free slots. Columns I-J: parent and its types.
    const cleanName = (parent: { label: string; code: string }) =>
      `${parent.label}_${parent.code}`.replace(/ /g, '_').replace(/\./g, '');
    let listRow = FIRST_DATA_ROW;
    let typeRow = FIRST_DATA_ROW;
    for (const parent of parents) {
      sheet.getCell(`G${listRow}`).value = cleanName(parent);
      sheet.getCell(`H${listRow}`).value = parent.free;
      listRow++;
      for (const type of parent.types) {
        sheet.getCell(`I${typeRow}`).value = cleanName(parent);
        sheet.getCell(`J${typeRow}`).value = type;
        typeRow++;
      }
    }
    const lastParent = FIRST_DATA_ROW + parents.length - 1;
    const lastType = Math.max(typeRow - 1, FIRST_DATA_ROW);
    const defaultType = lang === 'ar' ? 'نوع افتراضي' : 'Default Type';
    const required = lang === 'ar' ? 'الاسم مطلوب' : 'Name is required';
    for (let row = FIRST_DATA_ROW; row < FIRST_DATA_ROW + rows; row++) {
      sheet.getCell(`A${row}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`$G$${FIRST_DATA_ROW}:$G$${lastParent}`],
      };
      sheet.getCell(`B${row}`).value = {
        formula: `IF(A${row} <> "", "${defaultType}", "")`,
      };
      sheet.getCell(`B${row}`).dataValidation = {
        type: 'list',
        allowBlank: false,
        showErrorMessage: true,
        formulae: [
          `OFFSET($J$${FIRST_DATA_ROW}, MATCH(A${row}, $I$${FIRST_DATA_ROW}:$I$${lastType}, 0) - 1, 0, COUNTIF($I$${FIRST_DATA_ROW}:$I$${lastType}, A${row}), 1)`,
        ],
      };
      for (const column of ['C', 'D']) {
        sheet.getCell(`${column}${row}`).value = {
          formula: `IF(A${row} <> "", "${required}", "")`,
        };
      }
    }
    return {
      name: `${lang === 'en' ? 'Tree Accounts Input Template' : 'نموذج إدخال حسابات الشجرة'}.xlsx`,
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
    };
  }

  /** Reads a filled template and creates the accounts in one transaction. */
  async importTree(userId: string, source: Buffer): Promise<void> {
    const sheetRows = (await readRows(source, { headingRow: 3 })).map((row) =>
      Object.values(row),
    );
    const parentNames = sheetRows
      .map((cells) => cells[6])
      .filter((value): value is string => typeof value === 'string');
    const rows = this.dataRows(sheetRows);

    const accounts = await this.prisma.accountTree.findMany({
      where: VISIBLE(userId),
      include: { types: true },
    });
    const known = (account: (typeof accounts)[number]): KnownAccount => {
      const other = account.types.find((link) => !link.mainType);
      const main = account.types.find((link) => link.mainType);
      return {
        id: account.id,
        code: account.code,
        nature: account.accountNature,
        childTypeId:
          (account.types.length > 1
            ? other?.accountTypeTreeId
            : main?.accountTypeTreeId) ?? null,
      };
    };
    const assets = await this.prisma.accountTypeTree.findFirst({
      where: { nameEn: 'Assets' },
    });
    const planned = prepareImport(rows, {
      rootCodes: accounts.filter((a) => a.position === 1).map((a) => a.code),
      byCode: (code) => {
        const account = accounts.find((a) => a.code === code);
        return account && known(account);
      },
      byId: (id) => {
        const account = accounts.find((a) => a.id === id);
        return account && known(account);
      },
      childCodes: (id) =>
        accounts.filter((a) => a.parentId === id).map((a) => a.code),
      assetsTypeId: assets?.id ?? null,
      parentNames,
    });
    await this.prisma.$transaction(async (tx) => {
      for (const account of planned) {
        await tx.accountTree.create({
          data: {
            id: account.id,
            userId,
            parentId: account.parentId,
            position: account.position,
            nameAr: account.nameAr,
            nameEn: account.nameEn,
            descriptionAr: account.descriptionAr,
            descriptionEn: account.descriptionEn,
            code: account.code,
            canReceiveAndPay: false,
            balance: money(0),
            accountNature: account.nature,
            options: {
              add: true,
              edit: true,
              view: true,
              move: true,
              delete: true,
            },
            types: {
              create: { accountTypeTreeId: account.typeId, mainType: true },
            },
          },
        });
      }
    });
  }

  /** Rows from column A down to the first empty parent cell. */
  private dataRows(sheetRows: unknown[][]): ImportRow[] {
    const rows: ImportRow[] = [];
    const text = (value: unknown) =>
      typeof value === 'string' || typeof value === 'number'
        ? String(value)
        : null;
    const name = (value: unknown) => {
      const content = text(value);
      return content && !PLACEHOLDER.test(content) ? content : null;
    };
    for (const cells of sheetRows) {
      const parent = text(cells[0]);
      if (!parent) break;
      rows.push({
        parent,
        nameAr: name(cells[2]),
        nameEn: name(cells[3]),
        descriptionAr: text(cells[4]),
        descriptionEn: text(cells[5]),
      });
    }
    return rows;
  }
}
