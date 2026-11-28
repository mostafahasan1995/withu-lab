import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import { LaravelBoolean, ToNumber } from '../common/dto-helpers';

const required = () => [Trimmed(), IsNotEmpty(), IsString(), MaxLength(255)];
const optionalText = () => [Trimmed(), Sometimes(), IsString(), MaxLength(255)];
const apply =
  (decorators: PropertyDecorator[]): PropertyDecorator =>
  (target, key) =>
    decorators.forEach((decorator) => decorator(target, key));

/** `unit_categories` add: the image file is read separately. */
export class CategoryAddDto {
  @apply(required()) name: string;
  @apply(required()) description: string;
  @Sometimes() @LaravelBoolean() address?: boolean;
  @IsOptional() sort_number?: unknown;
}

export class CategoryUpdateDto {
  @apply(optionalText()) name?: string;
  @apply(optionalText()) description?: string;
  @Sometimes() @LaravelBoolean() address?: boolean;
  @IsOptional() sort_number?: unknown;
}

export class TypeAddDto {
  @apply(required()) name: string;
  @apply(required()) description: string;
  @IsOptional() sort_number?: unknown;
}

export class TypeUpdateDto {
  @apply(optionalText()) name?: string;
  @apply(optionalText()) description?: string;
  @IsOptional() sort_number?: unknown;
}

/** Body of `updateSort` for categories and types. */
export class SortDto {
  @IsArray() @IsNotEmpty() ids: string[];
  @IsArray()
  @IsNotEmpty()
  @IsInt({ each: true })
  @ToNumber()
  sort_number: number[];
}

export class MainInfoAddDto {
  @apply(required()) name: string;
}

export class MainInfoUpdateDto {
  @apply(optionalText()) name?: string;
  @Sometimes() @ToNumber() @IsInt() count?: number;
}

export class MainDescriptionAddDto {
  @apply(required()) name: string;
  @apply(required()) description: string;
}

export class MainDescriptionUpdateDto {
  @apply(optionalText()) name?: string;
  @apply(optionalText()) description?: string;
}

export class FeatureAddDto {
  @apply(required()) name: string;
  @apply(required()) description: string;
  @Trimmed() @IsNotEmpty() @IsString() type: string;
}

export class FeatureUpdateDto {
  @apply(optionalText()) name?: string;
  @apply(optionalText()) description?: string;
  @Trimmed() @Sometimes() @IsString() type?: string;
}

export class MainInfoRef {
  @Trimmed() @IsNotEmpty() @IsString() id: string;
}

export class MainInfoForTypeDto {
  @Trimmed() @IsNotEmpty() @IsString() id: string;
  @IsArray()
  @ArrayMinSize(0)
  @ValidateNested({ each: true })
  @Type(() => MainInfoRef)
  mainInfo: MainInfoRef[];
}
