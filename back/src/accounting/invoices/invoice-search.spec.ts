import { supplierSearch } from '../../warehouse/lookups/lookups.service';
import { invoiceSearch } from './invoice-search';

describe('list search filters', () => {
  it('ignores an empty or non-text search', () => {
    expect(invoiceSearch(undefined)).toEqual({});
    expect(invoiceSearch('   ')).toEqual({});
    expect(invoiceSearch(['a'])).toEqual({});
    expect(supplierSearch('')).toEqual({});
    expect(supplierSearch({ a: 1 })).toEqual({});
  });

  it('matches invoices by number, readable id or supplier (case-insensitive, "#" dropped)', () => {
    const contains = { contains: 'BIL000001', mode: 'insensitive' };
    expect(invoiceSearch(' #BIL000001 ')).toEqual({
      OR: [
        { invoiceNumber: contains },
        { uniqueId: contains },
        { supplierName: contains },
      ],
    });
  });

  it('matches suppliers by any text field or the exact readable id', () => {
    const where = supplierSearch('#12');
    expect(where.OR).toHaveLength(6);
    expect(where.OR).toContainEqual({ uniqueId: '12' });
    expect(where.OR).toContainEqual({
      name: { contains: '#12', mode: 'insensitive' },
    });
  });

  it('uses the first 100 characters only', () => {
    const where = invoiceSearch('x'.repeat(150));
    expect(where.OR?.[0]).toEqual({
      invoiceNumber: { contains: 'x'.repeat(100), mode: 'insensitive' },
    });
  });
});
