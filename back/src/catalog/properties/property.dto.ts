import { IsOptional } from 'class-validator';

/** `PUT .../property/update/{id}`: no request class in the old code; the body is read as is. */
export class PropertyUpdateDto {
  @IsOptional() nameProperty?: string;
  @IsOptional() descriptionProperty?: string;
  @IsOptional() is_complete_property?: unknown;
  @IsOptional() location?: unknown;
}
