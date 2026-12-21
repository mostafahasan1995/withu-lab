import {
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import {
  IsBetween,
  IsLaravelBoolean,
  IsTimeHi,
  LaravelBoolean,
  ToNumber,
} from '../common/dto-helpers';

const ONE = [1, '1', true];

/** The other rules run only for a value: missing, null and "" pass (null and "" clear the column). */
export const IfFilled = () =>
  ValidateIf(
    (_object, value) => value !== undefined && value !== null && value !== '',
  );

/** Fields the two wizard requests share. Loose fields are only whitelisted (the old code read them unvalidated). */
class WizardFields {
  @Sometimes() @IsIn(['request', 'auto']) reservation_type?: string;
  @Sometimes() @IsString() unit_type_id?: string;
  @Sometimes() @IsString() unit_category_id?: string;
  @Sometimes() @IsString() type_hosting_id?: string;
  @Sometimes() @IsString() entry_method_id?: string;
  @Sometimes() @IsString() property_id?: string;
  @Sometimes() @ToNumber() @IsInt() price?: number;
  @Sometimes() @IsIn(['day', 'hour']) type?: string;
  /** Hour price of a unit that also rents by the day (`price` + `type: day`); null clears it. */
  @IfFilled() @ToNumber() @IsInt() hour_price?: number | null;
  /** Furnished (1) or unfurnished (0). */
  @Sometimes() @LaravelBoolean() furnished?: boolean;
  @Sometimes() @IsIn(ONE) is_complete_unit?: unknown;
  @Sometimes() @IsIn(ONE) is_complete_property?: unknown;
  @Sometimes() @IsTimeHi() access_time?: string;
  @Sometimes() @IsTimeHi() leaving_time?: string;

  @IsOptional() features?: unknown;
  @IsOptional() mainInfo?: unknown;
  @IsOptional() long_time_prices?: unknown;
  @IsOptional() last_week_price?: unknown;
  @IsOptional() services?: unknown;
  @IsOptional() location?: unknown;
  @IsOptional() nameProperty?: unknown;
  @IsOptional() descriptionProperty?: unknown;
  @IsOptional() less_time_reservation?: unknown;
  @IsOptional() more_time_reservation?: unknown;
  @IsOptional() num_unit?: unknown;
  @IsOptional() house_rules?: unknown;
  @IsOptional() availability_window?: unknown;
  @IsOptional() num_person_guest?: unknown;
  @IsOptional() deposit?: unknown;
}

/** `addUnitRequest` of `POST business/property/add`. */
export class AddWizardDto extends WizardFields {
  // Decorators run bottom to top: required, integer, between (the order of the Laravel rules).
  @IsBetween(1, 20)
  @IsInt()
  @ToNumber()
  @IsDefined()
  num_step: number;

  @IsOptional() nameUnit?: unknown;
  @IsOptional() descriptionUnit?: unknown;
  @IsOptional() main_items?: unknown;
  @IsOptional() selected_services?: unknown;
  @IsOptional() exception?: unknown;
}

/** `updatePropertyAndUnitRequest` of `PUT .../property/updatePropertyUnit`. */
export class UpdateWizardDto extends WizardFields {
  @Sometimes() @IsBetween(1, 20) num_step?: number;
  @Sometimes() @IsString() unit_id?: string;

  @IsOptional() title?: unknown;
  @IsOptional() description?: unknown;
  @IsOptional() mainItems?: unknown;
}

/** `UpdateUnitRequest` of `PUT .../unit/update/{id}`. */
export class UpdateUnitDto {
  @Sometimes() @IsString() type_hosting_id?: string;
  @Sometimes() @IsIn(['auto', 'request']) reservation_type?: string;

  @IsOptional() unit_category_id?: unknown;
  @IsOptional() unit_type_id?: unknown;
  @IsOptional() entry_method_id?: unknown;
  @IsOptional() property_id?: unknown;
  @IsOptional() title?: unknown;
  @IsOptional() description?: unknown;
  @IsOptional() house_rules?: unknown;
  @IsOptional() num_unit?: unknown;
  @IsOptional() num_person_guest?: unknown;
  @IsOptional() deposit?: unknown;
  /** Furnished (1) or unfurnished (0). */
  @Sometimes() @LaravelBoolean() furnished?: boolean;
  @IsOptional() access_time?: unknown;
  @IsOptional() leaving_time?: unknown;
  @IsOptional() availability_window?: unknown;
  @IsOptional() less_time_reservation?: unknown;
  @IsOptional() more_time_reservation?: unknown;
  @IsOptional() num_step?: unknown;
  @IsOptional() is_complete_unit?: unknown;
}

export class UpdateUnitCategoryDto {
  @Sometimes() @IsString() unit_category_id?: string;
}

export class UpdateTypeMainInfoDto {
  @Sometimes() @IsString() unit_type_id?: string;
  @IsOptional() mainInfo?: unknown;
  @Sometimes() @ToNumber() @IsNumber() num_person_guest?: number;
  @IsOptional() deposit?: unknown;
}

export class UpdateFeaturesDto {
  @IsOptional() features?: unknown;
}

export class UpdateExceptionsDto {
  @IsOptional() exceptions?: unknown;
}

export class UpdateMainItemsDto {
  @IsOptional() main_items?: unknown;
  @IsOptional() mainItems?: unknown;
}

/** `updateServices` has no request class: the body is read as is. */
export class UpdateServicesDto {
  @IsOptional() services?: unknown;
}

export class UpdateStatusDto {
  @Trimmed()
  @IsNotEmpty()
  @IsIn(['active', 'inactive', 'refuse'])
  status: string;
}

export class UpdateReservationStatusDto {
  @Trimmed()
  @IsNotEmpty()
  @IsIn(['maintenance', 'available'])
  reservation_status: string;
}

export class UpdateTimingDto {
  @IsOptional() availability_window?: unknown;
  @Sometimes() @ToNumber() @IsInt() less_time_reservation?: number;
  @Sometimes() @ToNumber() @IsInt() more_time_reservation?: number;
}

export class UpdateLongPriceDto {
  @Trimmed() @IsNotEmpty() @IsString() long_price_id: string;
  @IsBetween(1, 100) @IsInt() @ToNumber() @Sometimes() price?: number;
  @IsBetween(1, 100) @IsInt() @ToNumber() @Sometimes() updated_price?: number;
  @Sometimes() @IsLaravelBoolean() deleted_price?: unknown;
}

export class AcceptUnitDto {
  @Trimmed() @IsNotEmpty() @IsIn(['refused', 'accepted']) status: string;
  @Sometimes() @IsString() message?: string;
}

/** `saveUnitVideoRequest`: paths of media uploaded earlier (`saveTempMedia`). */
export class SaveMediaDto {
  @IsOptional() video?: unknown;
  @IsOptional() 'main-image'?: unknown;
  @IsOptional() images?: unknown;
}

const DATE_OR_DATETIME = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/;

/** `DisplayActiveUnitsRequest` plus the filters the repository reads without validation. */
export class SearchQuery {
  @IsOptional() @IsIn(['day', 'hour']) type?: string;
  @IsOptional() @Matches(DATE_OR_DATETIME) startDate?: string;
  @IsOptional() @Matches(DATE_OR_DATETIME) endDate?: string;
  @IsOptional() num_person_guest?: unknown;
  @IsOptional() reservation_type?: unknown;
  @IsOptional() lng_max?: unknown;
  @IsOptional() lat_max?: unknown;
  @IsOptional() lat_min?: unknown;
  @IsOptional() lng_min?: unknown;
  @IsOptional() min_price?: unknown;
  @IsOptional() max_price?: unknown;
  @IsOptional() category_id?: unknown;
  @IsOptional() unit_type_id?: unknown;
  @IsOptional() city?: unknown;
  @IsOptional() feature_ids?: unknown;
  @IsOptional() get_count?: unknown;
  @IsOptional() main_info_id?: unknown;
  @IsOptional() main_info_count?: unknown;
  @IsOptional() get_offer?: unknown;
  @IsOptional() get_deal?: unknown;
  @IsOptional() asc?: unknown;
  /** One host's units (the web host profile): the owner's id and a part of the title. */
  @IsOptional() owner_id?: unknown;
  @IsOptional() search?: unknown;
  @IsOptional() per_page?: unknown;
  @IsOptional() page?: unknown;
}
