import {
  cleanTermsText,
  hasVisibleText,
  TERMS_TEXT_MAX,
  visibleText,
} from './terms-html';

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

describe('visibleText', () => {
  it('counts like the web editor: no markup, <br> as one character, entities as one', () => {
    expect(visibleText('<p>a &amp; b</p><p>c<br>d</p>')).toBe('a & bc d');
    expect(visibleText('<p>&#1576;&#x628;&nbsp;</p>')).toBe('بب\u00a0');
    expect(
      visibleText('<h2 class="text-align-center"><strong>x</strong></h2>'),
    ).toBe('x');
  });

  it('counts plain text as it is', () => {
    expect(visibleText('a < b & c')).toBe('a < b & c');
  });

  it('lets 2500 formatted characters through and finds the 2501st', () => {
    const full = `<p><strong>${'a'.repeat(TERMS_TEXT_MAX)}</strong></p>`;
    expect(visibleText(full)).toHaveLength(TERMS_TEXT_MAX);
    expect(visibleText(`<p>${'a'.repeat(TERMS_TEXT_MAX)}<br></p>`).length).toBe(
      TERMS_TEXT_MAX + 1,
    );
  });
});
