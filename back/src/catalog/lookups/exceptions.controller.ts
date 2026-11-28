import {
  Body,
  Controller,
  Delete,
  Get,
  InternalServerErrorException,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { ruleKeyFailure } from '../common/failures';
import { MSG } from '../common/http';
import { ExceptionBodyDto, ExceptionPageQuery } from './exception.dto';
import { ExceptionService } from './exception.service';

const DEFAULT_PER_PAGE = 50;

/**
 * `Route::resource('exceptions')`. The old controller has no `create` and `edit`
 * methods: those two routes always answered 500 and still do.
 */
@Controller('admin/PropertySection/exceptions')
@AdminAuth()
export class ExceptionsController {
  constructor(private readonly exceptions: ExceptionService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  index(
    @Query() _query: ExceptionPageQuery,
    @Page(DEFAULT_PER_PAGE) page: PageRequest,
  ) {
    return this.exceptions.list(page);
  }

  @Get('create')
  create(): never {
    throw new InternalServerErrorException();
  }

  @Post()
  @ResponseMessage(MSG.displayed)
  async store(@Body() dto: ExceptionBodyDto) {
    await this.exceptions.create(dto);
    return true;
  }

  @Get(':id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string, @Query() _query: ExceptionPageQuery) {
    await this.require(id);
    return this.exceptions.show(id);
  }

  @Get(':id/edit')
  edit(): never {
    throw new InternalServerErrorException();
  }

  @Put(':id')
  @ResponseMessage(MSG.displayed)
  put(@Param('id') id: string, @Body() dto: ExceptionBodyDto) {
    return this.update(id, dto);
  }

  @Patch(':id')
  @ResponseMessage(MSG.displayed)
  patch(@Param('id') id: string, @Body() dto: ExceptionBodyDto) {
    return this.update(id, dto);
  }

  @Delete(':id')
  @ResponseMessage(MSG.displayed)
  async remove(@Param('id') id: string) {
    await this.require(id);
    await this.exceptions.remove(id);
    return true;
  }

  private async update(id: string, dto: ExceptionBodyDto): Promise<true> {
    await this.require(id);
    await this.exceptions.update(id, dto);
    return true;
  }

  /** `id`: `uuid|exists:exceptions,id`. */
  private async require(id: string): Promise<void> {
    if (!isUuid(id)) {
      throw ruleKeyFailure('id', 'uuid', 'The id must be a valid UUID.');
    }
    if (!(await this.exceptions.find(id))) {
      throw ruleFailure('id', 'exists');
    }
  }
}
