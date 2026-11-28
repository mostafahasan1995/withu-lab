import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Sometimes } from '../common/validation/sometimes.decorator';

// Laravel's `boolean` rule accepts true, false, 1, 0, "1" and "0".
const toBoolean = ({ value }: { value: unknown }) => {
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return value;
};

const emptyToUndefined = ({ value }: { value: unknown }) =>
  value === '' ? undefined : value;

/** Old `TypingRequest`. */
export class TypingDto {
  @IsNotEmpty()
  @IsUUID()
  chat_id: string;

  @IsNotEmpty()
  @IsUUID()
  chat_participant: string;

  @Transform(toBoolean)
  @IsNotEmpty()
  @IsBoolean()
  is_typing: boolean;
}

/** Old `SendMessageRequest`. `media` (a file) and "message or media" are checked in the service. */
export class SendMessageDto {
  @IsNotEmpty()
  @IsUUID()
  chat_id: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  message?: string;
}

/** Old `ReadMessageRequest`; `chat_id` comes from the route. */
export class ReadMessagesDto {
  @IsNotEmpty()
  @IsArray()
  @ArrayNotEmpty()
  ids: string[];
}

/** Old `CreateChatRequest`. `media` (a file) is checked in the service. */
export class CreateChatDto {
  @IsNotEmpty()
  @IsString()
  unit_id: string;

  @Sometimes()
  @IsString()
  @MaxLength(65535)
  message?: string;

  @IsNotEmpty()
  @IsString()
  reservation_details: string;
}
