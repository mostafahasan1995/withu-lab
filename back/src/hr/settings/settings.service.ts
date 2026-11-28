import { Inject, Injectable } from '@nestjs/common';
import { assertImageUpload } from '../../common/validation/uploaded-image';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { HrLookups } from '../hr-lookups';
import { apiRow } from '../hr-support';
import { SalarySettingsDto, SettingsHrDto } from './settings.dto';

const SIGNATURE_FOLDER = 'images/HR/Signature';
const SIGNATURE_MAX_KB = 2048;

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: HrLookups,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  /** Each call adds a settings row; payroll reads the latest one. */
  async storeHr(userId: string, dto: SettingsHrDto, image?: UploadedFile) {
    if (image) {
      assertImageUpload(image, 'image', SIGNATURE_MAX_KB);
    }
    const path = image
      ? await this.storage.save(image, SIGNATURE_FOLDER)
      : null;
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
        hrManager: dto.hr_manager ?? null,
        image: path,
      },
    });
    // The old model had no JSON cast, so `data` came back as the encoded text.
    return { ...apiRow(row), data: JSON.stringify(rules) };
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
