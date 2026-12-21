import { bannerTitleText } from './banner-title';

describe('bannerTitleText', () => {
  it('drops the stars around the orange words', () => {
    expect(bannerTitleText('قد يكون *أقرب مما تتخيل.*')).toBe(
      'قد يكون أقرب مما تتخيل.',
    );
  });

  it('reads the line break, and any run of spaces, as one space', () => {
    expect(bannerTitleText('مكانك المفضل\nقد يكون *أقرب*')).toBe(
      'مكانك المفضل قد يكون أقرب',
    );
    expect(bannerTitleText('  a \r\n\t b  ')).toBe('a b');
  });

  it('keeps a title without markers as it is', () => {
    expect(bannerTitleText('لحظات تستحق أن تعيشها')).toBe(
      'لحظات تستحق أن تعيشها',
    );
  });

  it('is empty for stars and spaces only', () => {
    expect(bannerTitleText(' * ** \n')).toBe('');
  });
});
