import { withMissingRows, withTranslatedNames } from './translated-names';

describe('withTranslatedNames', () => {
  const translated = [
    { id: 'a', name: 'شاليه', description: 'وصف' },
    { id: 'b', name: null },
  ];

  it('takes the name and description of the translated row with the same id', () => {
    expect(
      withTranslatedNames(
        { id: 'a', name: 'Chalet', description: 'text', sort: 1 },
        translated,
      ),
    ).toEqual({ id: 'a', name: 'شاليه', description: 'وصف', sort: 1 });
  });

  it('keeps the stored texts without a translation', () => {
    const row = { id: 'c', name: 'Villa' };
    expect(withTranslatedNames(row, translated)).toBe(row);
    expect(withTranslatedNames(row, null)).toBe(row);
    expect(withTranslatedNames({ id: 'b', name: 'Room' }, translated)).toEqual({
      id: 'b',
      name: 'Room',
    });
  });

  it('adds no description to a row that has none', () => {
    expect(
      withTranslatedNames({ id: 'a', name: 'Chalet' }, translated),
    ).toEqual({ id: 'a', name: 'شاليه' });
  });
});

describe('withMissingRows', () => {
  it('appends the stored rows the translation does not have yet', () => {
    expect(
      withMissingRows(
        [{ id: 'a', name: 'واي فاي' }],
        [
          { id: 'a', name: 'Wi-Fi' },
          { id: 'b', name: 'Sauna' },
        ],
      ),
    ).toEqual([
      { id: 'a', name: 'واي فاي' },
      { id: 'b', name: 'Sauna' },
    ]);
    expect(withMissingRows(null, [{ id: 'b' }])).toEqual([{ id: 'b' }]);
  });
});
