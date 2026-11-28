import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { parseFooterRequest } from './footer-request';

const png = { mimetype: 'image/png', buffer: Buffer.from('x') };
const issuesOf = (run: () => unknown): string[] => {
  try {
    run();
  } catch (error) {
    if (error instanceof ValidationFailedException) {
      return error.issues.map((issue) => `${issue.path}:${issue.rule}`);
    }
    throw error;
  }
  return [];
};

describe('parseFooterRequest', () => {
  it('needs only the footer id', () => {
    expect(parseFooterRequest({ id: 'f1' })).toEqual({ id: 'f1' });
    expect(issuesOf(() => parseFooterRequest({}))).toEqual(['id:required']);
  });

  it('tells an absent text field from a cleared one', () => {
    const input = parseFooterRequest({ id: 'f1', introduction: '' });
    expect(input).toHaveProperty('introduction', null);
    expect(input).not.toHaveProperty('copyright');
  });

  it('requires what each operation needs', () => {
    expect(
      issuesOf(() =>
        parseFooterRequest({
          id: 'f1',
          social_media: [{ operation: 'create' }, { operation: 'update' }],
          groups: [
            { operation: 'create', items: [{ operation: 'create' }] },
            { operation: 'delete' },
            { operation: 'wrong' },
          ],
        }),
      ),
    ).toEqual([
      'social_media.0.icon:required',
      'social_media.0.url:required',
      'social_media.1.id:required',
      'groups.0.name:required',
      'groups.0.items.0.sort:required',
      'groups.1.id:required',
      'groups.2.operation:in',
    ]);
  });

  it('checks urls, images and the item sort', () => {
    expect(
      issuesOf(() =>
        parseFooterRequest({
          id: 'f1',
          logo: { mimetype: 'text/plain', buffer: Buffer.from('x') },
          social_media: [{ operation: 'create', icon: png, url: 'nope' }],
          groups: [
            {
              operation: 'update',
              id: 'g1',
              items: [
                { operation: 'create', sort: '-1', url: 'https://a.test' },
                { operation: 'create', sort: 'x' },
              ],
            },
          ],
        }),
      ),
    ).toEqual([
      'logo:image',
      'social_media.0.url:url',
      'groups.0.items.0.sort:min_numeric',
      'groups.0.items.1.sort:integer',
    ]);
  });

  it('reads multipart objects keyed by index like arrays', () => {
    const input = parseFooterRequest({
      id: 'f1',
      groups: {
        0: {
          operation: 'update',
          id: 'g1',
          items: { 0: { operation: 'delete', id: 'i1' } },
        },
      },
    });
    expect(input.groups?.[0].items?.[0]).toMatchObject({
      operation: 'delete',
      id: 'i1',
    });
  });
});
