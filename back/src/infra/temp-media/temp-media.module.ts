import { Module } from '@nestjs/common';
import { TempMediaController } from './temp-media.controller';
import { TempMediaService } from './temp-media.service';

@Module({
  controllers: [TempMediaController],
  providers: [TempMediaService],
})
export class TempMediaModule {}
