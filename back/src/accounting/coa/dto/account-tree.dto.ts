import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trimmed } from '../../../common/validation/trimmed.decorator';
import {
  IsLaravelBoolean,
  IsExistingId,
  Nullable,
  Sometimes,
} from '../../common/validators';

/** Old `AddRequest` (code, parent and type are checked against the tree in the service). */
export class AddAccountDto {
  @Nullable()
  @Trimmed()
  @IsString()
  main_account_id?: string | null;

  @Trimmed()
  @IsNotEmpty()
  account_type_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name_en: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name_ar: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  code: string;

  @Nullable()
  @IsString()
  description_en?: string | null;

  @Nullable()
  @IsString()
  description_ar?: string | null;

  @IsNotEmpty()
  @IsLaravelBoolean()
  can_receive_and_pay: boolean;
}

/** Old `UpdateRequest` (the account id is the route parameter). */
export class UpdateAccountDto {
  @Sometimes()
  @Trimmed()
  @IsExistingId()
  account_type_id?: string;

  @Sometimes()
  @IsString()
  name_ar?: string;

  @Sometimes()
  @IsString()
  name_en?: string;

  @Sometimes()
  @IsString()
  code?: string;

  @Nullable()
  @IsString()
  description_ar?: string | null;

  @Nullable()
  @IsString()
  description_en?: string | null;

  @Sometimes()
  @IsLaravelBoolean()
  can_receive_and_pay?: boolean;
}

/** Old `MoveRequest`. */
export class MoveAccountDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  account_parent_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  account_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  account_type_id: string;
}

/** Old `UpdateSpeedRequest` for the name route. */
export class SpeedNameDto {
  @Sometimes()
  @IsString()
  code?: string;

  @Sometimes()
  @IsString()
  name?: string;
}

/** Old `UpdateSpeedRequest` for the type route. */
export class SpeedTypeDto {
  @Sometimes()
  @IsString()
  @IsExistingId()
  type_id?: string;
}

/** Old `UpdateSpeedRequest` for the description route. */
export class SpeedDescriptionDto {
  @Sometimes()
  @IsString()
  description?: string;
}
