import { Module } from '@nestjs/common';
import { DictionariesController } from './dictionaries.controller';
import { DictionariesService } from './dictionaries.service';
import { ExperiencesController } from './experiences.controller';
import { ExperiencesService } from './experiences.service';

/** Exciting experiences offered by lessors and the admin dictionaries behind them. */
@Module({
  controllers: [ExperiencesController, DictionariesController],
  providers: [ExperiencesService, DictionariesService],
})
export class ExperiencesModule {}
