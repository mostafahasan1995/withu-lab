import { ValidationFailedException } from '../common/validation/validation-failed.exception';

export interface MediaFile {
  originalname: string;
  buffer: Buffer;
}

const fail = (rule: string, fallback: string, args = {}) =>
  new ValidationFailedException([{ path: 'media', rule, args, fallback }]);

/** Laravel `mimes:<extensions>` (and `max:<kilobytes>` when given) on the `media` file. */
export function assertMedia(
  file: MediaFile,
  extensions: readonly string[],
  maxKb?: number,
): void {
  const extension = file.originalname.split('.').pop()?.toLowerCase() ?? '';
  if (!extensions.includes(extension)) {
    const values = extensions.join(', ');
    throw fail('mimes', `The media must be a file of type: ${values}.`, {
      values,
    });
  }
  if (maxKb !== undefined && file.buffer.length > maxKb * 1024) {
    throw fail(
      'max_file',
      `The media may not be greater than ${maxKb} kilobytes.`,
      {
        max: maxKb,
      },
    );
  }
}

/** `SendMessageRequest`: `mimes:jpg,jpeg,png,mp4,mov,avi,mkv|max:10240`. */
export const assertMessageMedia = (file: MediaFile) =>
  assertMedia(file, ['jpg', 'jpeg', 'png', 'mp4', 'mov', 'avi', 'mkv'], 10240);

/** `CreateChatRequest`: `mimes:jpeg,png,jpg,gif,pdf,doc,docx`. */
export const assertChatMedia = (file: MediaFile) =>
  assertMedia(file, ['jpeg', 'png', 'jpg', 'gif', 'pdf', 'doc', 'docx']);
