import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsDefined } from 'class-validator';

/** Old `DeleteNotificationsRequest`. */
export class DeleteNotificationsDto {
  @ApiProperty({ type: [String], description: 'Notification ids' })
  @IsDefined()
  @IsArray()
  values: string[];
}
