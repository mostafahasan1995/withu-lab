import { BadRequestException } from '@nestjs/common';
import { normalizePhone, normalizePhoneOrFail } from './normalize-phone';

describe('normalizePhone', () => {
  it.each([
    ['0512345678', '966512345678'],
    ['512345678', '966512345678'],
    ['05', '9665'],
  ])('turns %s into %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['966512345678', '0412345678', '+966512345678', '', '12345'])(
    'rejects %p',
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );

  it('answers 400 for an invalid phone', () => {
    expect(() => normalizePhoneOrFail('0412345678')).toThrow(
      BadRequestException,
    );
    expect(normalizePhoneOrFail('0512345678')).toBe('966512345678');
  });
});
