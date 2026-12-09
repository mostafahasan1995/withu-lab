import { customerTextWhere } from './customer.service';

describe('customerTextWhere', () => {
  it('gives no condition without text', () => {
    expect(customerTextWhere(undefined)).toEqual({});
    expect(customerTextWhere('   ')).toEqual({});
    expect(customerTextWhere(' # ')).toEqual({});
  });

  it('looks for the text in the name, company, phone, identity and number', () => {
    const like = { contains: 'Ali', mode: 'insensitive' };
    expect(customerTextWhere('  Ali ')).toEqual({
      OR: [
        { username: like },
        { companyName: like },
        { phone: like },
        { identityResidence: like },
        { uniqueId: like },
      ],
    });
  });

  it('ignores a leading # and keeps at most 100 characters', () => {
    const where = customerTextWhere('#12');
    expect(where.OR?.[4]).toEqual({
      uniqueId: { contains: '12', mode: 'insensitive' },
    });
    const [first] = customerTextWhere('x'.repeat(150)).OR as [
      { username: { contains: string } },
    ];
    expect(first.username.contains).toHaveLength(100);
  });
});
