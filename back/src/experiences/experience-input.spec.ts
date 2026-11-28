import { type FieldFile, readExperienceInput } from './experience-input';

const file = (fieldname: string): FieldFile => ({
  fieldname,
  originalname: 'a.png',
  mimetype: 'image/png',
  buffer: Buffer.from('x'),
});

describe('readExperienceInput', () => {
  it('reads columns, converting flags and ignoring unknown fields', () => {
    const { columns } = readExperienceInput(
      {
        title: 'T',
        special: '1',
        status: 'false',
        closed: 0,
        unknown: 'x',
        main_price: '10',
      },
      [],
    );
    expect(columns).toEqual({
      title: 'T',
      special: true,
      status: false,
      closed: false,
      main_price: '10',
    });
  });

  it('reads relation lists from JSON arrays and multipart objects', () => {
    const input = readExperienceInput(
      {
        language: ['l1'],
        exceptions: { 0: 'e1', 1: 'e2' },
        features: { 0: { id: 'f1', title: 'Guide' }, 1: { id: 'f2' } },
        category_child: [{ id: 'c1', count: '3' }],
        location: { lng: '46.7' },
      },
      [],
    );
    expect(input.languageIds).toEqual(['l1']);
    expect(input.exceptionIds).toEqual(['e1', 'e2']);
    expect(input.features).toEqual([
      { id: 'f1', title: 'Guide' },
      { id: 'f2', title: null },
    ]);
    expect(input.categoryChildren).toEqual([{ id: 'c1', count: 3 }]);
    expect(input.location).toEqual({ lng: '46.7' });
  });

  it('splits the main image from the gallery', () => {
    const main = file('main_image');
    const one = file('images');
    const two = file('images[]');
    const input = readExperienceInput({}, [main, one, two, file('other')]);
    expect(input.mainImage).toBe(main);
    expect(input.images).toEqual([one, two]);
  });
});
