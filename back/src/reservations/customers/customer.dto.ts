import {
  Allow,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';

/** Fields both customer requests share; each is optional in the update. */
class CustomerFields {
  @Sometimes() @IsString() @MaxLength(255) username?: string;

  @Sometimes() @IsString() @MaxLength(255) company_name?: string;

  @Sometimes() @IsDateString() date_of_birth?: string;

  @Allow() tax_number?: string;

  @Allow() full_address?: string;

  @Allow() national_address_country?: string;

  @Allow() national_address_street?: string;

  @Allow() national_address_postal_code?: string;

  @Allow() national_address_sub_number?: string;

  @Allow() national_address_building_num?: string;

  @Allow() national_address_neighborhood?: string;
}

/** `AddCustomerRequest` [V400]. */
export class AddCustomerDto extends CustomerFields {
  @IsNotEmpty() @IsString() @MaxLength(255) identity_residence: string;

  @IsNotEmpty() @IsIn(['identity', 'residence']) identity_type:
    'identity' | 'residence';

  @IsNotEmpty() @IsString() @MaxLength(255) nationality: string;

  @IsNotEmpty() @IsString() @MaxLength(20) phone: string;

  @IsNotEmpty() city: string;

  @Sometimes() @IsString() @MaxLength(255) commercial_register?: string;

  @IsNotEmpty() country: string;

  @IsNotEmpty() @IsIn(['individual', 'company']) type: 'individual' | 'company';
}

/** `updateCustomerInfoRequest` [V400]; the customer id comes from the path. */
export class UpdateCustomerDto extends CustomerFields {
  @Sometimes() @IsString() @MaxLength(255) identity_residence?: string;

  @Sometimes() @IsIn(['identity', 'residence']) identity_type?:
    'identity' | 'residence';

  @Sometimes() @IsString() @MaxLength(255) nationality?: string;

  @Sometimes() @IsString() @MaxLength(20) phone?: string;

  @Allow() city?: string;

  @Allow() country?: string;

  @Sometimes() @IsIn(['individual', 'company']) type?: 'individual' | 'company';

  @Sometimes() @IsString() @MaxLength(255) commercial_register?: string;
}
