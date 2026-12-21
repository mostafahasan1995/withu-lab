/**
 * A banner title as the website shows it. The admin wraps the words the site paints orange in
 * stars (`قد يكون *أقرب مما تتخيل.*`) and may break the title into two lines; the site hides the
 * stars. This is the plain text of such a title: stars removed, line breaks and runs of spaces
 * one space, trimmed. The admin's title search uses it on both sides.
 */
export function bannerTitleText(title: string): string {
  return title.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
}
