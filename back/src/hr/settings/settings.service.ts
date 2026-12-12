import { Inject, Injectable } from '@nestjs/common';
import { assertImageUpload } from '../../common/validation/uploaded-image';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { HrSettingsFile } from '../../generated/prisma/client';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { HrLookups } from '../hr-lookups';
import { apiRow, idOrNull, missing, notOwnedId } from '../hr-support';
import { SalarySettingsDto, SettingsHrDto } from './settings.dto';

const SIGNATURE_FOLDER = 'images/HR/Signature';
const SIGNATURE_MAX_KB = 2048;

const FILES_FOLDER = 'images/HR/Files';
/** Most files one upload takes. */
export const SETTINGS_FILES_PER_UPLOAD = 10;
export const SETTINGS_FILE_MAX_KB = 5120;
/** Images and PDF (the web page's "اضافة ملفات"). */
const FILE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const fail = (
  path: string,
  rule: string,
  fallback: string,
  args: Record<string, unknown> = {},
) => new ValidationFailedException([{ path, rule, args, fallback }]);

const fileJson = (file: HrSettingsFile) =>
  apiRow(file, { hidden: ['userId', 'updatedAt'] });

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: HrLookups,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  /**
   * The user's latest HR settings (the one payroll reads) and the settings files. New route
   * for the web settings page; `data` is the list of delay / extra rules.
   */
  async showHr(userId: string) {
    const [latest, files] = await Promise.all([
      this.latestHr(userId),
      this.prisma.hrSettingsFile.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return {
      id: latest?.id ?? null,
      data: Array.isArray(latest?.data) ? latest.data : [],
      hr_manager: latest?.hrManager ?? null,
      image: latest?.image ?? null,
      updated_at: latest ? apiRow(latest).updated_at : null,
      files: files.map(fileJson),
    };
  }

  /**
   * Each call adds a settings row; payroll reads the latest one. The HR manager and the
   * signature image stay those of the previous row when they are not sent.
   */
  async storeHr(userId: string, dto: SettingsHrDto, image?: UploadedFile) {
    if (image) {
      assertImageUpload(image, 'image', SIGNATURE_MAX_KB);
    }
    const previous = await this.latestHr(userId);
    const path = image
      ? await this.storage.save(image, SIGNATURE_FOLDER)
      : (previous?.image ?? null);
    const rules = dto.data.map(
      ({ from_minute, to_minute, salary_percentage, type }) => ({
        from_minute,
        to_minute,
        salary_percentage,
        type,
      }),
    );
    const row = await this.prisma.settingsHr.create({
      data: {
        userId,
        data: rules,
        hrManager: dto.hr_manager ?? previous?.hrManager ?? null,
        image: path,
      },
    });
    // The old model had no JSON cast, so `data` came back as the encoded text.
    return { ...apiRow(row), data: JSON.stringify(rules) };
  }

  /** Adds files to the user's HR settings files (images or PDF, up to 5 MB each). */
  async addFiles(userId: string, files: UploadedFile[] = []) {
    if (files.length === 0) {
      throw fail('files', 'required', 'The files field is required.');
    }
    if (files.length > SETTINGS_FILES_PER_UPLOAD) {
      throw fail(
        'files',
        'max_array',
        `The files may not have more than ${SETTINGS_FILES_PER_UPLOAD} items.`,
        { max: SETTINGS_FILES_PER_UPLOAD },
      );
    }
    for (const [index, file] of files.entries()) {
      const path = `files.${index}`;
      if (!FILE_TYPES[file.mimetype]) {
        const values = [...new Set(Object.values(FILE_TYPES))].join(', ');
        throw fail(
          path,
          'mimes',
          `The ${path} must be a file of type: ${values}.`,
          { values },
        );
      }
      if (file.buffer.length > SETTINGS_FILE_MAX_KB * 1024) {
        throw fail(
          path,
          'max_file',
          `The ${path} may not be greater than ${SETTINGS_FILE_MAX_KB} kilobytes.`,
          { max: SETTINGS_FILE_MAX_KB },
        );
      }
    }
    const saved: HrSettingsFile[] = [];
    for (const file of files) {
      const path = await this.storage.save(file, FILES_FOLDER);
      saved.push(
        await this.prisma.hrSettingsFile.create({
          data: {
            userId,
            path,
            name: file.originalname.slice(0, 255),
            mimeType: file.mimetype,
            size: file.buffer.length,
          },
        }),
      );
    }
    return saved.map(fileJson);
  }

  /** Deletes one of the user's settings files (and the stored file). */
  async removeFile(userId: string, id: string) {
    const file = idOrNull(id)
      ? await this.prisma.hrSettingsFile.findUnique({ where: { id } })
      : null;
    if (!file) {
      throw missing('id');
    }
    if (file.userId !== userId) {
      throw notOwnedId();
    }
    await this.prisma.hrSettingsFile.delete({ where: { id } });
    await this.storage.delete(file.path);
    return true;
  }

  private latestHr(userId: string) {
    return this.prisma.settingsHr.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async storeSalary(userId: string, dto: SalarySettingsDto) {
    const accounts = {
      employee_dues_creditors: dto.employee_dues_creditors,
      salaries_direct_cost_expenses: dto.salaries_direct_cost_expenses,
      general_salaries_expenses: dto.general_salaries_expenses,
      bonus_expense_account: dto.bonus_expense_account,
      revenue_account_deductions: dto.revenue_account_deductions,
    };
    for (const [path, id] of Object.entries(accounts)) {
      await this.lookups.accountTree(id, path);
    }
    const row = await this.prisma.salarySetting.create({
      data: {
        userId,
        employeeDuesCreditors: dto.employee_dues_creditors,
        salariesDirectCostExpenses: dto.salaries_direct_cost_expenses,
        generalSalariesExpenses: dto.general_salaries_expenses,
        bonusExpenseAccount: dto.bonus_expense_account,
        revenueAccountDeductions: dto.revenue_account_deductions,
      },
    });
    return apiRow(row);
  }
}
