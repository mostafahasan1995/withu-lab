import { assertChatMedia, assertMessageMedia } from './media-rules';

const file = (originalname: string, size = 10) => ({
  originalname,
  buffer: Buffer.alloc(size),
});

describe('media rules', () => {
  it('accepts allowed extensions', () => {
    expect(() => assertMessageMedia(file('a.MP4'))).not.toThrow();
    expect(() => assertChatMedia(file('a.pdf'))).not.toThrow();
  });

  it('rejects other types and big message files', () => {
    expect(() => assertMessageMedia(file('a.pdf'))).toThrow();
    expect(() => assertChatMedia(file('a.mp4'))).toThrow();
    expect(() => assertMessageMedia(file('a.png', 10241 * 1024))).toThrow();
  });
});
