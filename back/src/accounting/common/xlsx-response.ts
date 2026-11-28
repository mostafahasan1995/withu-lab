import type { Response } from 'express';
import { I18nContext } from 'nestjs-i18n';

export interface XlsxFile {
  name: string;
  buffer: Buffer;
}

/** Sends an Excel download (the old `Excel::download`); the file is not wrapped in the JSON envelope. */
export function sendXlsx(res: Response, file: XlsxFile): void {
  res.set({
    'Content-Type':
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  });
  res.send(file.buffer);
}

/** Request language limited to the two the data has (the old code fell back to Arabic). */
export const requestLang = (): 'ar' | 'en' =>
  I18nContext.current()?.lang === 'en' ? 'en' : 'ar';
