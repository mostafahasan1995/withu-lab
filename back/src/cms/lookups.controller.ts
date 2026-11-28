import {
  Controller,
  Get,
  Headers,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ProblemOnErrorInterceptor } from '../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { currentLang } from './support/translated-data';
import { LookupsService } from './lookups.service';

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class LookupsController {
  constructor(private readonly service: LookupsService) {}

  @Get('Category')
  @ResponseMessage('Data displayed successfully')
  categories(@Query('search') search?: string) {
    return this.service.categories(search || undefined);
  }

  @Get('configData')
  @ResponseMessage('ok')
  config() {
    return this.service.config();
  }

  @Get(['translatedConfig', 'business/translatedConfig'])
  @ResponseMessage('ok')
  translatedConfig(@Headers('monetaryunit') monetaryUnit?: string) {
    return this.service.translatedConfig(currentLang(), monetaryUnit || 'SAR');
  }
}
