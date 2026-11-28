import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { MSG, orNotFound } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { User } from '../../generated/prisma/client';
import { AddContractDto, UpdateContractDto } from './contract.dto';
import { ContractService } from './contract.service';

/** Rental contract templates (`business/contract`). */
@Controller('business/contract')
@BusinessAuth()
export class ContractController {
  constructor(private readonly contracts: ContractService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  list(@CurrentUser() user: User) {
    return this.contracts.list(user.id);
  }

  @Post('add')
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.created)
  add(@Body() dto: AddContractDto, @CurrentUser() user: User) {
    return this.contracts.add(user.id, dto);
  }

  /** POST used for update. */
  @Post('update/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateContractDto,
    @CurrentUser() user: User,
  ) {
    return orNotFound(await this.contracts.update(user.id, id, dto));
  }

  @Get(':id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string, @CurrentUser() user: User) {
    return orNotFound(await this.contracts.show(user.id, id));
  }

  @Delete(':id')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string, @CurrentUser() user: User) {
    return orNotFound(await this.contracts.remove(user.id, id));
  }
}
