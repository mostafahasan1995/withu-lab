import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { toValidationIssues } from '../../common/validation/to-validation-issues';
import {
  AcceptUnitDto,
  AddWizardDto,
  UpdateLongPriceDto,
  UpdateStatusDto,
  UpdateWizardDto,
} from './unit.dto';

type Issue = { path: string; rule: string };

/** Validates like the global pipe (transform on, unknown fields stripped) and lists `path:rule`. */
function check<T extends object>(type: new () => T, body: object): string[] {
  const instance = plainToInstance(type, body);
  const errors = validateSync(instance, {
    whitelist: true,
    validationError: { target: true, value: false },
  });
  return toValidationIssues(errors).map(
    (issue: Issue) => `${issue.path}:${issue.rule}`,
  );
}

describe('add wizard rules (addUnitRequest)', () => {
  it.each([1, 2, 10, 19, 20, '7'])('accepts num_step %s', (num_step) => {
    expect(check(AddWizardDto, { num_step })).toEqual([]);
  });

  it.each([0, 21, -1, 100])(
    'rejects num_step %s as out of 1..20',
    (num_step) => {
      expect(check(AddWizardDto, { num_step })).toEqual([
        'num_step:between_numeric',
      ]);
    },
  );

  it('requires num_step, and reports the integer rule before the range', () => {
    expect(check(AddWizardDto, {})).toEqual(['num_step:required']);
    expect(check(AddWizardDto, { num_step: 'x' })[0]).toBe('num_step:integer');
    expect(check(AddWizardDto, { num_step: 1.5 })[0]).toBe('num_step:integer');
  });

  it('checks reservation type, rent type, price and completion flags', () => {
    expect(
      check(AddWizardDto, {
        num_step: 1,
        reservation_type: 'week',
        type: 'month',
        price: 'free',
        is_complete_unit: 0,
        is_complete_property: 2,
      }),
    ).toEqual(
      expect.arrayContaining([
        'reservation_type:in',
        'type:in',
        'price:integer',
        'is_complete_unit:in',
        'is_complete_property:in',
      ]),
    );
    expect(
      check(AddWizardDto, {
        num_step: 1,
        reservation_type: 'auto',
        type: 'hour',
        price: '120',
        is_complete_unit: 1,
        is_complete_property: '1',
      }),
    ).toEqual([]);
  });

  it('checks the H:i format of access and leaving time', () => {
    expect(
      check(AddWizardDto, {
        num_step: 1,
        access_time: '9:00',
        leaving_time: '24:00',
      }),
    ).toEqual(['access_time:date_format', 'leaving_time:date_format']);
    expect(
      check(AddWizardDto, {
        num_step: 1,
        access_time: '09:00',
        leaving_time: '23:59',
      }),
    ).toEqual([]);
  });

  it('keeps nested wizard data untouched for the service', () => {
    const dto = plainToInstance(AddWizardDto, {
      num_step: 2,
      mainInfo: [{ id: 'x', count: 3 }],
      location: { lat: '1' },
      unknown_field: true,
    });
    expect(validateSync(dto, { whitelist: true })).toEqual([]);
    expect(dto.mainInfo).toEqual([{ id: 'x', count: 3 }]);
    expect(dto).not.toHaveProperty('unknown_field');
  });
});

describe('update wizard rules (updatePropertyAndUnitRequest)', () => {
  it('allows every step to be left out, but keeps the 1..20 range', () => {
    expect(check(UpdateWizardDto, {})).toEqual([]);
    expect(check(UpdateWizardDto, { num_step: 20 })).toEqual([]);
    expect(check(UpdateWizardDto, { num_step: 0 })).toEqual([
      'num_step:between_numeric',
    ]);
    expect(check(UpdateWizardDto, { num_step: 21 })).toEqual([
      'num_step:between_numeric',
    ]);
  });

  it('checks the same field rules as the add step', () => {
    expect(
      check(UpdateWizardDto, {
        reservation_type: 'x',
        type: 'y',
        price: 'z',
        is_complete_unit: 5,
      }),
    ).toEqual(
      expect.arrayContaining([
        'reservation_type:in',
        'type:in',
        'price:integer',
        'is_complete_unit:in',
      ]),
    );
  });
});

describe('furnished and hour price (add and update wizard)', () => {
  it.each([
    ['add', (body: object) => check(AddWizardDto, { num_step: 1, ...body })],
    ['update', (body: object) => check(UpdateWizardDto, body)],
  ])(
    '%s accepts flags and an hour price, and null clears the hour price',
    (_name, run) => {
      for (const furnished of [true, false, 1, 0, '1', '0']) {
        expect(run({ furnished })).toEqual([]);
      }
      for (const hour_price of [60, '60', 0, null, '']) {
        expect(run({ hour_price })).toEqual([]);
      }
      expect(run({ furnished: 'yes', hour_price: 'x' })).toEqual([
        'hour_price:integer',
        'furnished:boolean',
      ]);
    },
  );

  it('casts furnished to a boolean', () => {
    const dto = plainToInstance(AddWizardDto, { num_step: 1, furnished: '0' });
    expect(dto.furnished).toBe(false);
  });
});

describe('unit update rules', () => {
  it('accepts only the three admin-controlled statuses of a unit', () => {
    for (const status of ['active', 'inactive', 'refuse']) {
      expect(check(UpdateStatusDto, { status })).toEqual([]);
    }
    expect(check(UpdateStatusDto, { status: 'wait' })).toEqual(['status:in']);
    expect(check(UpdateStatusDto, {})).toEqual(['status:required']);
  });

  it('accepts the admin decision values', () => {
    expect(check(AcceptUnitDto, { status: 'accepted', message: 'ok' })).toEqual(
      [],
    );
    expect(check(AcceptUnitDto, { status: 'refused' })).toEqual([]);
    expect(check(AcceptUnitDto, { status: 'pending', message: 5 })).toEqual([
      'status:in',
      'message:string',
    ]);
  });

  it('keeps long-stay percentages between 1 and 100', () => {
    expect(check(UpdateLongPriceDto, { long_price_id: 'x', price: 1 })).toEqual(
      [],
    );
    expect(
      check(UpdateLongPriceDto, { long_price_id: 'x', price: 100 }),
    ).toEqual([]);
    expect(check(UpdateLongPriceDto, { long_price_id: 'x', price: 0 })).toEqual(
      ['price:between_numeric'],
    );
    expect(
      check(UpdateLongPriceDto, { long_price_id: 'x', updated_price: 101 }),
    ).toEqual(['updated_price:between_numeric']);
    expect(
      check(UpdateLongPriceDto, { long_price_id: 'x', deleted_price: 'maybe' }),
    ).toEqual(['deleted_price:boolean']);
    expect(check(UpdateLongPriceDto, {})).toEqual(['long_price_id:required']);
  });
});
