import { attachFiles, fieldPath, type FieldFile } from './multipart';

const file = (fieldname: string): FieldFile => ({
  fieldname,
  originalname: 'a.png',
  mimetype: 'image/png',
  buffer: Buffer.from('x'),
});

describe('fieldPath', () => {
  it('splits bracket field names', () => {
    expect(fieldPath('groups[0][items][1][icon]')).toEqual([
      'groups',
      '0',
      'items',
      '1',
      'icon',
    ]);
    expect(fieldPath('logo')).toEqual(['logo']);
  });
});

describe('attachFiles', () => {
  it('puts files into the nested body without touching the original', () => {
    const body = { groups: [{ name: 'A', items: [{ sort: '1' }] }] };
    const logo = file('logo');
    const icon = file('groups[0][items][0][icon]');
    const result = attachFiles(body, [logo, icon]) as {
      logo: unknown;
      groups: { items: { icon: unknown; sort: string }[] }[];
    };
    expect(result.logo).toBe(logo);
    expect(result.groups[0].items[0]).toMatchObject({ icon, sort: '1' });
    expect(body).toEqual({ groups: [{ name: 'A', items: [{ sort: '1' }] }] });
  });

  it('creates the missing arrays and objects on the way', () => {
    const icon = file('social_media[1][icon]');
    const result = attachFiles({}, [icon]) as {
      social_media: { icon: unknown }[];
    };
    expect(Array.isArray(result.social_media)).toBe(true);
    expect(result.social_media[1].icon).toBe(icon);
  });
});
