import { BadRequestException } from '@nestjs/common';
import {
  normalizePhone,
  normalizePhoneOrFail,
  storedPhoneForms,
} from './normalize-phone';

describe('normalizePhone', () => {
  it.each([
    ['0512345678', '966512345678'],
    ['512345678', '966512345678'],
    ['966512345678', '966512345678'],
  ])('turns %s into %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it('is idempotent', () => {
    const once = normalizePhone('0551234500');
    expect(once).toBe('966551234500');
    expect(normalizePhone(once as string)).toBe(once);
  });

  it.each([
    '0412345678',
    '+966512345678',
    '00966512345678',
    '966412345678',
    '',
    '05',
    '5',
    '9665',
    '12345',
    '051234567',
    '05123456789',
    '51234567',
    '5123456789',
    '96651234567',
    '9665123456789',
    '05 1234 5678',
    '05a2345678',
  ])('rejects %p', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it('answers 400 for an invalid phone', () => {
    expect(() => normalizePhoneOrFail('0412345678')).toThrow(
      BadRequestException,
    );
    expect(normalizePhoneOrFail('0512345678')).toBe('966512345678');
    expect(normalizePhoneOrFail('966512345678')).toBe('966512345678');
  });
});

describe('storedPhoneForms', () => {
  it('lists the normalised phone first, then the older forms of the same number', () => {
    expect(storedPhoneForms('966512345678')).toEqual([
      '966512345678',
      '0512345678',
      '512345678',
      '+966512345678',
    ]);
  });
});
