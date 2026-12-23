import { Inject, Injectable } from '@nestjs/common';
import { FILE_STORAGE } from '../../common/storage/file-storage';
import type {
  FileStorage,
  UploadedFile,
} from '../../common/storage/file-storage';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { customFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { ChartSeeder } from '../seed/chart-seeder.service';
import type { Lang } from '../coa/account-tree.service';
import {
  GeneralSettingsDto,
  PaymentAccountSettingsDto,
} from '../misc/dto/misc.dto';

const SIGNATURE_FOLDER = 'images/ERP/Accounting/Settings/GeneralSettings';
const SIGNATURE_TYPES = /^image\/(jpeg|png|gif|webp)$/;
const NOT_OWNED = 'The attribute does not belong to the authenticated user';
const DEFAULT_COLOR = '0xFF5A409B';

/** Accounting settings of a business (old `GeneralSettingsService`, `PaymentAccountSettingsService`). */
@Injectable()
export class AccountingSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeder: ChartSeeder,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  /** Current general settings + sale/return policy (defaults before the first save). */
  async getGeneral(userId: string) {
    const row = await this.prisma.accountingGeneralSetting.findUnique({
      where: { userId },
    });
    if (!row) {
      return {
        accounting_manager: null,
        signature: null,
        document_header_footer_color: DEFAULT_COLOR,
        sales_and_return_policy: null,
      };
    }
    return this.present(row);
  }

  async saveGeneral(
    userId: string,
    dto: GeneralSettingsDto,
    signature?: UploadedFile,
  ) {
    if (
      signature &&
      (!SIGNATURE_TYPES.test(signature.mimetype) ||
        signature.size > 2048 * 1024)
    ) {
      throw new ValidationFailedException([
        {
          path: 'signature',
          rule: signature.size > 2048 * 1024 ? 'max_file' : 'image',
          args: { max: 2048 },
          fallback: 'The signature must be an image.',
        },
      ]);
    }
    const current = await this.prisma.accountingGeneralSetting.findUnique({
      where: { userId },
    });
    const path =
      signature && (await this.storage.save(signature, SIGNATURE_FOLDER));
    const data = {
      ...(dto.accounting_manager !== undefined && {
        accountingManager: dto.accounting_manager,
      }),
      ...(dto.document_header_footer_color !== undefined && {
        documentHeaderFooterColor: dto.document_header_footer_color,
      }),
      ...(path && { signature: path }),
    };
    const row = await this.prisma.accountingGeneralSetting.upsert({
      where: { userId },
      create: { userId, documentHeaderFooterColor: DEFAULT_COLOR, ...data },
      update: data,
    });
    if (path && current?.signature)
      await this.storage.delete(current.signature);
    return this.present(row);
  }

  /** Saves the policy text sent in the body (the old route had no validation). */
  async savePolicy(userId: string, policy: unknown) {
    const text = typeof policy === 'string' ? policy : null;
    const row = await this.prisma.accountingGeneralSetting.upsert({
      where: { userId },
      create: { userId, salesAndReturnPolicy: text },
      update: { salesAndReturnPolicy: text },
    });
    return this.present(row);
  }

  async paymentAccounts(userId: string, lang: Lang) {
    const count = await this.prisma.paymentAccountSetting.count({
      where: { userId },
    });
    if (!count) {
      await this.prisma.$transaction((tx) =>
        this.seeder.seedPaymentSettings(tx, userId),
      );
    }
    return this.listPaymentAccounts(userId, lang);
  }

  async updatePaymentAccounts(
    userId: string,
    dto: PaymentAccountSettingsDto,
    lang: Lang,
  ) {
    const entries = dto.payment_account ?? [];
    await this.assertOwnership(userId, entries);
    await this.prisma.$transaction(
      entries.map((entry) =>
        this.prisma.paymentAccountSetting.update({
          where: { id: entry.id },
          data: { accountTreeId: entry.account_id },
        }),
      ),
    );
    return this.listPaymentAccounts(userId, lang);
  }

  /** Old `VerifyOwnershipRule`: the setting and the account must both be the business' own. */
  private async assertOwnership(
    userId: string,
    entries: NonNullable<PaymentAccountSettingsDto['payment_account']>,
  ) {
    for (const [index, entry] of entries.entries()) {
      const setting = isUuid(entry.id)
        ? await this.prisma.paymentAccountSetting.findUnique({
            where: { id: entry.id },
          })
        : null;
      if (!setting) throw ruleFailure(`payment_account.${index}.id`, 'exists');
      if (setting.userId !== userId)
        throw customFailure(`payment_account.${index}.id`, NOT_OWNED);
      const account = isUuid(entry.account_id)
        ? await this.prisma.accountTree.findFirst({
            where: { id: entry.account_id, deletedAt: null },
          })
        : null;
      if (!account)
        throw ruleFailure(`payment_account.${index}.account_id`, 'exists');
      if (account.userId !== userId) {
        throw customFailure(`payment_account.${index}.account_id`, NOT_OWNED);
      }
    }
  }

  private async listPaymentAccounts(userId: string, lang: Lang) {
    const [settings, accounts] = await Promise.all([
      this.prisma.paymentAccountSetting.findMany({
        where: { userId },
        include: { paymentMethod: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.accountTree.findMany({
        where: { userId, canReceiveAndPay: true, deletedAt: null },
        orderBy: { code: 'asc' },
      }),
    ]);
    return settings.map((setting) => ({
      id: setting.id,
      payment_name: setting.paymentMethod.name,
      account_tree: accounts.map((account) => ({
        id: account.id,
        name: lang === 'ar' ? account.nameAr : account.nameEn,
        code: account.code,
        status: account.id === setting.accountTreeId,
      })),
    }));
  }

  private present(row: object) {
    return presentRow(row, { hidden: ['createdAt', 'updatedAt'] });
  }
}
