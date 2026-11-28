import { IsNotEmpty } from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Old addUpdateBankRequest. The required `image` file is checked separately. */
export class BankDto {
  @Trimmed()
  @IsNotEmpty()
  name: string;
}
