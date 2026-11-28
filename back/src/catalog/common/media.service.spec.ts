import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { MediaService, UNIT_IMAGES_PER_REQUEST } from './media.service';

const media = new MediaService({
  save: jest.fn(),
  delete: jest.fn(),
});

const file = (mimetype: string, bytes = 10) => ({
  originalname: 'x',
  mimetype,
  buffer: Buffer.alloc(bytes),
});

/** The first issue (`path` and `rule`) the call fails with, or null. */
function issueOf(run: () => void) {
  try {
    run();
    return null;
  } catch (error) {
    if (!(error instanceof ValidationFailedException)) throw error;
    const [{ path, rule, args }] = error.issues;
    return { path, rule, args };
  }
}

describe('MediaService unit photos', () => {
  it('accepts JPEG, PNG and WebP up to 5 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(
        issueOf(() => media.assertUnitImage(file(type), 'main-image')),
      ).toBeNull();
    }
    expect(
      issueOf(() =>
        media.assertUnitImage(file('image/jpeg', 5120 * 1024), 'x'),
      ),
    ).toBeNull();
  });

  it('refuses SVG, GIF, other files and photos over 5 MB', () => {
    expect(
      issueOf(() => media.assertUnitImage(file('image/svg+xml'), 'main-image')),
    ).toEqual({
      path: 'main-image',
      rule: 'mimes',
      args: { values: 'jpeg, jpg, png, webp' },
    });
    expect(
      issueOf(() => media.assertUnitImage(file('image/gif'), 'x'))?.rule,
    ).toBe('mimes');
    expect(
      issueOf(() => media.assertUnitImage(file('text/html'), 'x'))?.rule,
    ).toBe('image');
    expect(
      issueOf(() =>
        media.assertUnitImage(file('image/png', 5120 * 1024 + 1), 'x'),
      ),
    ).toEqual({ path: 'x', rule: 'max_file', args: { max: 5120 } });
  });

  it('allows 10 gallery photos per request and names the failing one', () => {
    const ok = Array.from({ length: UNIT_IMAGES_PER_REQUEST }, () =>
      file('image/png'),
    );
    expect(issueOf(() => media.assertUnitImages(ok, 'newImages'))).toBeNull();
    expect(
      issueOf(() =>
        media.assertUnitImages([...ok, file('image/png')], 'newImages'),
      ),
    ).toEqual({
      path: 'newImages',
      rule: 'max_array',
      args: { max: 10 },
    });
    expect(
      issueOf(() =>
        media.assertUnitImages(
          [file('image/png'), file('image/svg+xml')],
          'images',
        ),
      )?.path,
    ).toBe('images.1');
  });
});
