import { ORDINARY_MORPH_TYPE } from '../common/morph-types';
import { canAttachQuote, quotedDates } from './quote-rules';

const now = new Date('2024-05-01T10:00:00Z');
const future = new Date('2024-05-01T10:30:00Z');
const quote = (over = {}) => ({
  ownerId: null,
  ownerType: null,
  expiresAt: future,
  priceDetails: { details_unit_prices: [{ unit_id: 'u1' }] },
  ...over,
});

describe('canAttachQuote', () => {
  it('accepts an anonymous or own quote for the unit', () => {
    expect(canAttachQuote(quote(), 't1', 'u1', now)).toBe(true);
    expect(
      canAttachQuote(
        quote({ ownerId: 't1', ownerType: ORDINARY_MORPH_TYPE }),
        't1',
        'u1',
        now,
      ),
    ).toBe(true);
  });

  it('rejects expired, foreign and other-unit quotes', () => {
    expect(canAttachQuote(quote({ expiresAt: now }), 't1', 'u1', now)).toBe(
      false,
    );
    expect(
      canAttachQuote(
        quote({ ownerId: 't2', ownerType: ORDINARY_MORPH_TYPE }),
        't1',
        'u1',
        now,
      ),
    ).toBe(false);
    expect(canAttachQuote(quote(), 't1', 'u2', now)).toBe(false);
  });

  it('does not check the unit when the quote does not name one', () => {
    expect(canAttachQuote(quote({ priceDetails: {} }), 't1', 'u2', now)).toBe(
      true,
    );
  });
});

describe('quotedDates', () => {
  it('reads from and to', () => {
    expect(quotedDates({ from: '2024-05-01', to: 3 })).toEqual({
      from: '2024-05-01',
      to: undefined,
    });
  });
});
