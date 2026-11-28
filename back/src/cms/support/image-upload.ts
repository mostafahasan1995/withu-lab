import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { assertImage, assertMimesMax } from '../../infra/http/upload-rules';
import type { UploadedFile } from '../../infra/storage/storage.types';

interface ImageRules {
  required?: boolean;
  extensions?: string[];
  maxKb?: number;
}

/** Laravel `required|image|mimes:...|max:...` for an uploaded file. */
export function checkImage(
  file: UploadedFile | undefined,
  field: string,
  rules: ImageRules,
): void {
  if (!file) {
    if (rules.required) {
      throw new ValidationFailedException([
        {
          path: field,
          rule: 'required',
          args: {},
          fallback: `The ${field} field is required.`,
        },
      ]);
    }
    return;
  }
  assertImage(file, field);
  if (rules.extensions && rules.maxKb) {
    assertMimesMax(file, field, rules.extensions, rules.maxKb);
  }
}
