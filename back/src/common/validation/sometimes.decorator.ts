import { ValidateIf } from 'class-validator';

/** Laravel `sometimes`: the other rules run only when the field is present. */
export const Sometimes = () =>
  ValidateIf((_object, value) => value !== undefined);
