import { UnprocessableEntityException } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NotificationsService } from '../../notifications/notifications.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { CatalogTranslation } from '../common/catalog-translation';
import type { MediaService } from '../common/media.service';
import type { UnitPresenter } from '../common/unit.presenter';
import { ADMIN_CALLER, businessCaller } from '../common/caller';
import { UnitManagementService } from './unit-management.service';
import type { UnitParts } from './unit-parts.service';

const UNIT = '7d1f3c2e-0000-4000-8000-000000000001';
const OWNER = businessCaller('owner-1');

/** `accepted`: the unit row the conditional update can match; `exists`: the unit is there at all. */
function setup({ accepted = false, exists = true } = {}) {
  const updateMany = jest.fn(
    async (args: { where: { acceptByAdmin?: string } }) => ({
      count:
        exists && (args.where.acceptByAdmin === undefined || accepted) ? 1 : 0,
    }),
  );
  const findFirst = jest.fn().mockResolvedValue(exists ? { id: UNIT } : null);
  const prisma = {
    unit: { updateMany, findFirst },
  } as unknown as PrismaService;
  const service = new UnitManagementService(
    prisma,
    {} as UnitPresenter,
    {} as UnitParts,
    {} as MediaService,
    {} as CatalogTranslation,
    {} as NotificationsService,
  );
  return { service, updateMany };
}

describe('UnitManagementService.updateStatus', () => {
  it('refuses an owner who turns on a unit the admin has not accepted', async () => {
    const { service, updateMany } = setup({ accepted: false });

    const attempt = service.updateStatus(UNIT, 'active', OWNER);

    await expect(attempt).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(attempt).rejects.toThrow('catalog.unit_not_accepted');
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: UNIT, deletedAt: null, acceptByAdmin: 'accepted' },
      data: { status: 'active' },
    });
  });

  it('lets the owner turn on an accepted unit', async () => {
    const { service } = setup({ accepted: true });

    await expect(service.updateStatus(UNIT, 'active', OWNER)).resolves.toBe(
      true,
    );
  });

  it('lets the owner turn a unit off without the acceptance check', async () => {
    const { service, updateMany } = setup({ accepted: false });

    await expect(service.updateStatus(UNIT, 'inactive', OWNER)).resolves.toBe(
      true,
    );
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: UNIT, deletedAt: null },
      data: { status: 'inactive' },
    });
  });

  it('lets an admin turn on any unit', async () => {
    const { service } = setup({ accepted: false });

    await expect(
      service.updateStatus(UNIT, 'active', ADMIN_CALLER),
    ).resolves.toBe(true);
  });

  it('answers false (404 at the route) for a unit that does not exist', async () => {
    const { service } = setup({ exists: false });

    await expect(service.updateStatus(UNIT, 'active', OWNER)).resolves.toBe(
      false,
    );
    await expect(service.updateStatus('nope', 'active', OWNER)).resolves.toBe(
      false,
    );
  });

  it('has the refusal text in Arabic and English', () => {
    const text = (lang: string) =>
      (
        JSON.parse(
          readFileSync(
            join(__dirname, '..', '..', 'i18n', lang, 'catalog.json'),
            'utf8',
          ),
        ) as Record<string, string>
      ).unit_not_accepted;

    expect(text('en')).toMatch(/activated only after/);
    expect(text('ar')).toMatch(/موافقة الإدارة/);
  });
});
