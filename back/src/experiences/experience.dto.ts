import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty } from 'class-validator';

// Laravel `boolean`: true, false, 1, 0, "1" and "0".
const toBoolean = (value: unknown): unknown => {
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  return value;
};

/** Old UpdateExcitingExperienceStatusRequest (the id comes from the path). */
export class UpdateExperienceStatusDto {
  @Transform(({ value }: { value: unknown }) => toBoolean(value))
  @IsNotEmpty()
  @IsBoolean()
  status: boolean;
}
