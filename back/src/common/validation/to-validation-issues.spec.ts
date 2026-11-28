import { plainToInstance, Type } from 'class-transformer';
import {
  IsInt,
  Length,
  IsNotEmpty,
  IsPhoneNumber,
  IsString,
  Min,
  ValidateNested,
  validateSync,
} from 'class-validator';
import { toValidationIssues } from './to-validation-issues';

class PaymentDto {
  @IsInt()
  @Min(1)
  amount: number;
}

class BookingDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @ValidateNested({ each: true })
  @Type(() => PaymentDto)
  payment_method: PaymentDto[];

  @IsPhoneNumber('SA')
  phone: string;
}

function issuesFor(plain: object) {
  return toValidationIssues(validateSync(plainToInstance(BookingDto, plain)));
}

describe('toValidationIssues', () => {
  it('reports only "required" for a missing field', () => {
    const issues = issuesFor({ payment_method: [], phone: '+966500000000' });

    expect(issues).toEqual([
      expect.objectContaining({ path: 'name', rule: 'required', args: {} }),
    ]);
  });

  it('builds dot paths for nested arrays and reads rule arguments', () => {
    const issues = issuesFor({
      name: 'Ali',
      payment_method: [{ amount: 5 }, { amount: 0 }],
      phone: '+966500000000',
    });

    expect(issues).toEqual([
      expect.objectContaining({
        path: 'payment_method.1.amount',
        rule: 'min_numeric',
        args: { min: 1 },
      }),
    ]);
  });

  it('keeps the class-validator message for rules without a mapping', () => {
    const issues = issuesFor({ name: 'Ali', payment_method: [], phone: '1' });

    expect(issues).toEqual([
      {
        path: 'phone',
        rule: 'isPhoneNumber',
        args: {},
        fallback: 'phone must be a valid phone number',
      },
    ]);
  });

  it('maps @Length to Laravel between (range) and size (exact)', () => {
    class CodeDto {
      @Length(10, 11)
      phone: string;

      @Length(4, 4)
      code: string;
    }
    const issues = toValidationIssues(
      validateSync(plainToInstance(CodeDto, { phone: '1', code: '12' })),
    );

    expect(issues).toEqual([
      expect.objectContaining({
        path: 'phone',
        rule: 'between_string',
        args: { min: 10, max: 11, size: 10 },
      }),
      expect.objectContaining({
        path: 'code',
        rule: 'size_string',
        args: { min: 4, max: 4, size: 4 },
      }),
    ]);
  });
});
