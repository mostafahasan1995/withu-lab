import {
  EDIT_CANCELLED,
  EDIT_ENDED,
  EDIT_WITH_U_DATES,
  ReservationEdit,
} from './reservation-edit.service';

const NOW = new Date('2030-03-01T12:00:00Z');
const ID = '0b6c1c9e-0000-4000-8000-0000000000e1';

/** The service with only `reservation.findFirst` behind it: every refusal comes before a write. */
function serviceWith(row: Record<string, unknown> | null) {
  const prisma = {
    reservation: { findFirst: jest.fn().mockResolvedValue(row) },
    $transaction: jest.fn(),
  };
  const edit = new ReservationEdit(
    prisma as never,
    { priceOf: jest.fn() } as never,
    {} as never,
    {} as never,
  );
  return { edit, prisma };
}

const booking = (over: Record<string, unknown> = {}) => ({
  id: ID,
  status: 'accept',
  reservationSource: 'reception',
  to: new Date('2030-03-05T21:00:00Z'),
  ...over,
});

const message = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return JSON.stringify((error as { issues?: unknown }).issues ?? null);
  }
  return 'resolved';
};

describe('ReservationEdit refusals', () => {
  it('answers null for an unknown id or another lessor', async () => {
    expect(
      await serviceWith(null).edit.update('l1', ID, { note: 'x' }, NOW),
    ).toBeNull();
    const { edit, prisma } = serviceWith(booking());
    expect(
      await edit.update('l1', 'not-a-uuid', { note: 'x' }, NOW),
    ).toBeNull();
    expect(prisma.reservation.findFirst).not.toHaveBeenCalled();
  });

  it('refuses cancelled and ended bookings before writing anything', async () => {
    const cancelled = serviceWith(booking({ status: 'cancel' }));
    expect(
      await message(cancelled.edit.update('l1', ID, { note: 'x' }, NOW)),
    ).toContain(EDIT_CANCELLED);
    const ended = serviceWith(
      booking({ to: new Date('2030-03-01T11:00:00Z') }),
    );
    expect(
      await message(ended.edit.update('l1', ID, { note: 'x' }, NOW)),
    ).toContain(EDIT_ENDED);
    expect(cancelled.prisma.$transaction).not.toHaveBeenCalled();
    expect(ended.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps the dates of a WithU booking', async () => {
    const online = serviceWith(booking({ reservationSource: 'with_u' }));
    expect(
      await message(online.edit.update('l1', ID, { from: '2030-03-10' }, NOW)),
    ).toContain(EDIT_WITH_U_DATES);
    expect(online.prisma.$transaction).not.toHaveBeenCalled();
  });
});
