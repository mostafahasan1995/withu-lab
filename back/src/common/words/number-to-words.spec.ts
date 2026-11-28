import { amountToWords, numberToWords } from './number-to-words';

describe('numberToWords', () => {
  it.each([
    [0, 'zero'],
    [7, 'seven'],
    [13, 'thirteen'],
    [21, 'twenty-one'],
    [100, 'one hundred'],
    [125, 'one hundred twenty-five'],
    [1000, 'one thousand'],
    [12345, 'twelve thousand three hundred forty-five'],
    [1000001, 'one million one'],
    [-5, 'minus five'],
  ])('en %p', (value, words) => {
    expect(numberToWords(value, 'en')).toBe(words);
  });

  it.each([
    [0, 'صفر'],
    [1, 'واحد'],
    [2, 'اثنان'],
    [11, 'أحد عشر'],
    [12, 'اثنا عشر'],
    [25, 'خمسة وعشرون'],
    [100, 'مائة'],
    [125, 'مائة وخمسة وعشرون'],
    [200, 'مئتان'],
    [1000, 'ألف'],
    [2000, 'ألفان'],
    [3000, 'ثلاثة آلاف'],
    [11000, 'أحد عشر ألفاً'],
    [100000, 'مائة ألف'],
    [1500, 'ألف وخمسمائة'],
    [2000000, 'مليونان'],
    [-5, 'سالب خمسة'],
  ])('ar %p', (value, words) => {
    expect(numberToWords(value, 'ar')).toBe(words);
  });

  it('defaults to Arabic and drops the fraction', () => {
    expect(numberToWords('25.9')).toBe('خمسة وعشرون');
  });

  it('accepts decimal strings beyond the float range', () => {
    expect(numberToWords('1000000000000', 'en')).toBe('one trillion');
  });

  it('rejects numbers that are too large', () => {
    expect(() => numberToWords('1e18', 'en')).toThrow(RangeError);
  });
});

describe('amountToWords', () => {
  it('writes riyals and halalas in English', () => {
    expect(amountToWords('125.50', 'en')).toBe(
      'one hundred twenty-five Saudi riyals and fifty halalas',
    );
    expect(amountToWords(1, 'en')).toBe('one Saudi riyal');
    expect(amountToWords('0.01', 'en')).toBe('one halala');
    expect(amountToWords(0, 'en')).toBe('zero Saudi riyals');
  });

  it('writes riyals and halalas in Arabic', () => {
    expect(amountToWords('125.50')).toBe(
      'مائة وخمسة وعشرون ريالاً وخمسون هللة',
    );
    expect(amountToWords(1)).toBe('ريال واحد');
    expect(amountToWords(2)).toBe('ريالان');
    expect(amountToWords(5)).toBe('خمسة ريالات');
    expect(amountToWords('0.02')).toBe('هللتان');
    expect(amountToWords('10.05')).toBe('عشرة ريالات وخمسة هللات');
  });

  it('rounds to 2 decimals first and handles negatives', () => {
    expect(amountToWords('1.005', 'en')).toBe('one Saudi riyal and one halala');
    expect(amountToWords('-3', 'en')).toBe('minus three Saudi riyals');
  });

  it('rejects an unknown currency', () => {
    expect(() => amountToWords(1, 'en', 'USD')).toThrow(RangeError);
  });
});
