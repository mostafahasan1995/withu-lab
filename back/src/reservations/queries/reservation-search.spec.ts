import { Prisma } from '../../generated/prisma/client';
import {
  paymentLinesOf,
  searchWhere,
  SEARCH_MAX,
  withBankNames,
} from './reservation-search';

const lessor = { kind: 'business' as const, id: 'lessor-1' };
const like = (contains: string) => ({ contains, mode: 'insensitive' });

describe('searchWhere', () => {
  it('matches the booking number and the guest names, without the leading #', () => {
    expect(searchWhere(lessor, '  #bn0001 ')).toEqual([
      { uniqueId: like('bn0001') },
      {
        userOrdinary: {
          is: {
            OR: [
              { username: like('bn0001') },
              { companyName: like('bn0001') },
              {
                lessorCustomers: {
                  some: {
                    userId: 'lessor-1',
                    deletedAt: null,
                    OR: [
                      { username: like('bn0001') },
                      { companyName: like('bn0001') },
                    ],
                  },
                },
              },
            ],
          },
        },
      },
    ]);
  });

  it("looks at the lessor's own customer list for a lessor, at every list for the admin", () => {
    expect(searchWhere({ kind: 'admin' }, 'Sara')?.[1]).toEqual({
      userOrdinary: {
        is: {
          OR: [
            { username: like('Sara') },
            { companyName: like('Sara') },
            {
              lessorCustomers: {
                some: {
                  deletedAt: null,
                  OR: [
                    { username: like('Sara') },
                    { companyName: like('Sara') },
                  ],
                },
              },
            },
          ],
        },
      },
    });
    const tenant = searchWhere({ kind: 'ordinary', id: 't-1' }, 'Sara');
    expect(JSON.stringify(tenant)).not.toContain('lessorCustomers');
  });

  it('also matches the property name and the unit title for a tenant', () => {
    expect(searchWhere({ kind: 'ordinary', id: 'tenant-1' }, '#Villa')).toEqual(
      [
        { uniqueId: like('Villa') },
        {
          userOrdinary: {
            is: {
              OR: [{ username: like('Villa') }, { companyName: like('Villa') }],
            },
          },
        },
        { property: { is: { name: like('Villa') } } },
        { reservedUnits: { some: { unit: { is: { title: like('Villa') } } } } },
      ],
    );
    expect(JSON.stringify(searchWhere(lessor, 'Villa'))).not.toContain(
      'reservedUnits',
    );
  });

  it('ignores an empty search and cuts a long one', () => {
    expect(searchWhere(lessor, undefined)).toBeNull();
    expect(searchWhere(lessor, ' # ')).toBeNull();
    const long = searchWhere(lessor, 'x'.repeat(500));
    expect(long?.[0]).toEqual({ uniqueId: like('x'.repeat(SEARCH_MAX)) });
  });
});

describe('paymentLinesOf', () => {
  it('reads the desk payments of the invoice', () => {
    expect(
      paymentLinesOf(
        [
          { id: 'm1', name: 'Cash', amount: 50 },
          { id: 'm2', name: 'Bank', amount: '20.50', bank_id: 'b1' },
          { id: 'm3', name: 'DeferredPayment' },
          'junk',
        ],
        [],
      ),
    ).toEqual([
      { name: 'Cash', amount: '50', bank_id: null },
      { name: 'Bank', amount: '20.5', bank_id: 'b1' },
      { name: 'DeferredPayment', amount: null, bank_id: null },
    ]);
  });

  it('falls back to the paid online payments', () => {
    expect(
      paymentLinesOf(null, [
        { provider: 'moyasar', amount: new Prisma.Decimal('120.00') },
      ]),
    ).toEqual([{ name: 'moyasar', amount: '120', bank_id: null }]);
    expect(paymentLinesOf(undefined, [])).toEqual([]);
  });
});

describe('withBankNames', () => {
  it('names the bank of each line that has one, and nothing for the others', () => {
    expect(
      withBankNames(
        [
          { name: 'Cash', amount: '200', bank_id: null },
          { name: 'Bank', amount: '200', bank_id: 'b1' },
          { name: 'Network', amount: '50', bank_id: 'gone' },
        ],
        [
          { id: 'b1', bankName: 'بنك الراجحي', accountName: 'حساب الشركة' },
          { id: 'b2', bankName: 'البنك الأهلي', accountName: null },
        ],
      ),
    ).toEqual([
      {
        name: 'Cash',
        amount: '200',
        bank_id: null,
        bank_name: null,
        account_name: null,
      },
      {
        name: 'Bank',
        amount: '200',
        bank_id: 'b1',
        bank_name: 'بنك الراجحي',
        account_name: 'حساب الشركة',
      },
      {
        name: 'Network',
        amount: '50',
        bank_id: 'gone',
        bank_name: null,
        account_name: null,
      },
    ]);
    expect(withBankNames([], [])).toEqual([]);
  });
});
