import { UnitNotPriceableError } from '../../pricing/calculator/price-data.loader';
import type { PrismaService } from '../../prisma/prisma.service';
import type {
  QuoteRequest,
  UnitPriceQuoter,
} from '../common/unit-price-quoter';
import { UnitExtras } from './unit-extras.service';

const request: QuoteRequest = {
  unitId: '9d2e313c-0000-4000-8000-000000000001',
  price: '250',
  rentType: 'day',
  from: null,
  to: null,
};

const extrasWith = (quote: UnitPriceQuoter['quote']) =>
  new UnitExtras({} as PrismaService, { quote });

describe('UnitExtras.quote', () => {
  it('gives the base price of a unit deleted while the list was built', async () => {
    const extras = extrasWith(() =>
      Promise.reject(new UnitNotPriceableError(request.unitId)),
    );
    await expect(extras.quote(request)).resolves.toMatchObject({
      price_before_discount: '250',
      price_after_discount: '250',
    });
  });

  it('lets any other pricing error through', async () => {
    const extras = extrasWith(() => Promise.reject(new Error('database down')));
    await expect(extras.quote(request)).rejects.toThrow('database down');
  });
});
