import { cleanTermsText, hasVisibleText } from './terms-html';

describe('cleanTermsText', () => {
  it('keeps the editor markup and the alignment classes', () => {
    const html =
      '<h2 class="text-align-center">Rules</h2><p><strong>No</strong> <em>smoking</em>, <u>quiet</u> <s>parties</s> <code>22:00</code> H<sub>2</sub>O x<sup>2</sup> <mark>!</mark></p><ul><li><p>One</p></li></ul><ol><li><p>Two</p></li></ol><blockquote><p>Note</p></blockquote>';
    expect(cleanTermsText(html)).toBe(html);
  });

  it('drops scripts, handlers, styles, links and images, and keeps their text', () => {
    expect(
      cleanTermsText(
        '<p style="color:red" onclick="x()" class="text-align-end evil">Hi <a href="javascript:alert(1)">there</a><img src=x onerror=alert(1)></p><script>alert(1)</script><style>p{}</style><iframe src="//x"></iframe>',
      ),
    ).toBe('<p class="text-align-end">Hi there</p>');
  });

  it('keeps plain text (no "<") as it is, for clients that send text', () => {
    expect(cleanTermsText('Tom & Jerry\nline 2 > 1')).toBe(
      'Tom & Jerry\nline 2 > 1',
    );
  });

  it('sanitizes text that only looks like plain text but holds a tag', () => {
    expect(cleanTermsText('a <img src=x onerror=alert(1)> b')).toBe('a  b');
  });
});

describe('hasVisibleText', () => {
  it('is false for an empty editor and blank text', () => {
    expect(hasVisibleText('<p></p>')).toBe(false);
    expect(hasVisibleText('<p>&nbsp; </p><p><br></p>')).toBe(false);
    expect(hasVisibleText('   ')).toBe(false);
  });

  it('is true for any visible character', () => {
    expect(hasVisibleText('<p><strong>x</strong></p>')).toBe(true);
    expect(hasVisibleText('plain')).toBe(true);
  });
});
