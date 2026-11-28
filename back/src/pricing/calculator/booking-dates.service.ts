import { Injectable } from '@nestjs/common';
import { problem } from '../../catalog/common/failures';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { isUuid } from '../../common/validation/is-uuid';
import { PriceDataLoader } from './price-data.loader';
import type { BookingDatesDto } from './reservation-price.dto';

const TEN_YEARS_MS = 10 * 365.25 * 86_400_000;

/** Rules of `BookingDatesRequest`. */
@Injectable()
export class BookingDatesService {
  constructor(private readonly loader: PriceDataLoader) {}

  /** The validated `units_id`. A request without them failed with a 500 in the old code. */
  async unitIds(dto: BookingDatesDto): Promise<string[]> {
    this.checkDates(dto);
    const ids = dto.units_id;
    if (!ids) {
      throw problem();
    }
    const known = await this.loader.existingUnitIds(ids.filter(isUuid));
    const bad = ids.findIndex((id) => !known.has(id));
    if (bad >= 0) {
      throw new ValidationFailedException([
        {
          path: `units_id.${bad}`,
          rule: 'exists',
          args: {},
          fallback: 'The selected units_id is invalid.',
        },
      ]);
    }
    return ids;
  }

  private checkDates(dto: BookingDatesDto): void {
    const now = Date.now();
    const from = dto.start_date ? Date.parse(dto.start_date) : now;
    const to = dto.end_date ? Date.parse(dto.end_date) : now + TEN_YEARS_MS;
    const issue = (path: string, rule: string, args = {}) =>
      new ValidationFailedException([
        { path, rule, args, fallback: `The ${path} is invalid.` },
      ]);
    if (Number.isNaN(from)) {
      throw issue('from', 'date');
    }
    if (Number.isNaN(to)) {
      throw issue('to', 'date');
    }
    if (to <= from) {
      throw issue('to', 'after', { date: 'from' });
    }
  }
}
