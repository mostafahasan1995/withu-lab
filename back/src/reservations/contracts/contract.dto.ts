import { Transform } from 'class-transformer';
import { IsString, MaxLength, ValidateBy } from 'class-validator';
import { LaravelBoolean } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';

/** The boolean forms Laravel accepts become real booleans; anything else is left for the validator. */
const toBoolean = (value: unknown): unknown => {
  if ([true, 1, '1'].includes(value as never)) return true;
  return [false, 0, '0'].includes(value as never) ? false : value;
};

const filled = (value: unknown) =>
  value !== undefined && value !== null && value !== '';

/** `required|string[|max:n]` with the custom "Please enter ..." text of `AddContractRequest`. */
function RequiredText(label: string, required: string, max?: number) {
  return ValidateBy({
    name: 'customRule',
    validator: {
      validate: (value: unknown) =>
        filled(value) &&
        typeof value === 'string' &&
        (max === undefined || value.length <= max),
      defaultMessage: (args) => {
        const value = args?.value;
        if (!filled(value)) return required;
        return typeof value === 'string'
          ? `The ${label} must not be greater than ${max} characters.`
          : `The ${label} must be a string.`;
      },
    },
  });
}

/** `AddContractRequest` [V422]. */
export class AddContractDto {
  @RequiredText('name', 'Please enter the name', 255) name: string;

  @RequiredText('description', 'Please enter the description', 255)
  description: string;

  @RequiredText('content', 'Please enter the content') content: string;

  @ValidateBy({
    name: 'customRule',
    validator: {
      validate: (value: unknown) =>
        [true, false, 1, 0, '1', '0'].includes(value as never),
      defaultMessage: (args) =>
        filled(args?.value)
          ? 'The active field must be true or false.'
          : 'Please enter contract status',
    },
  })
  @Transform(({ value }: { value: unknown }) => toBoolean(value))
  active: boolean;
}

/** `UpdateContractRequest` [V400]. */
export class UpdateContractDto {
  @Sometimes() @IsString() @MaxLength(255) name?: string;

  @Sometimes() @IsString() @MaxLength(255) description?: string;

  @Sometimes() @LaravelBoolean() active?: boolean;

  @Sometimes() @IsString() content?: string;
}
