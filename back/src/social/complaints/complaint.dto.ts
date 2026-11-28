import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Old AddUnitComplaintRequest. */
export class AddComplaintDto {
  @IsNotEmpty()
  @IsString()
  unit_id: string;

  @IsNotEmpty()
  @IsString()
  user_id: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  complaint?: string | null;

  @IsNotEmpty()
  @IsString()
  reason_complaint_id: string;
}
