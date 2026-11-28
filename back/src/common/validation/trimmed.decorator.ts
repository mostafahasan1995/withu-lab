import { Transform } from 'class-transformer';

/** Laravel's `TrimStrings` middleware (plus numbers sent as JSON numbers read as text). */
export const Trimmed = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value === 'number') {
      return String(value);
    }
    return typeof value === 'string' ? value.trim() : value;
  });
