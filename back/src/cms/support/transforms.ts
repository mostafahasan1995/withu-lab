import { Transform } from 'class-transformer';

/** Numbers sent as text (form fields) or JSON numbers both count as numbers. */
export const ToNumber = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      return Number.isNaN(parsed) ? value : parsed;
    }
    return value;
  });
