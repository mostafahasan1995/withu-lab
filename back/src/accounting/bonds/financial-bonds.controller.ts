import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as UploadedFileData } from '../../common/storage/file-storage';
import type { User } from '../../generated/prisma/client';
import { MULTER_LIMITS } from '../common/uploads';
import { StoreBondDto, UpdateBondDto } from './dto/bond.dto';
import { FinancialBondsService } from './financial-bonds.service';

/** Receipt and payment vouchers (old `FinancialBondController`). */
@ApiTags('Accounting / Financial bonds')
@Controller('business/ERP/Accounting/financialBond')
@BusinessAuth()
export class FinancialBondsController {
  constructor(private readonly bonds: FinancialBondsService) {}

  @Post()
  @HttpCode(201)
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(FileInterceptor('file', MULTER_LIMITS))
  @ResponseMessage('Data created successfully')
  store(
    @CurrentUser() user: User,
    @Body() dto: StoreBondDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.bonds.store(user.id, dto, file);
  }

  @Get()
  @ResponseMessage('ok')
  index(
    @CurrentUser() user: User,
    @Page(0) page: PageRequest,
    @Query('bond_model') bondModel?: string,
  ) {
    return this.bonds.index(user.id, page, bondModel);
  }

  @Get(':id')
  @ResponseMessage('common.ok')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.bonds.show(user.id, id);
  }

  @Delete(':id')
  @ResponseMessage('common.ok')
  async remove(@CurrentUser() user: User, @Param('id') id: string) {
    await this.bonds.delete(user.id, id);
    return null;
  }

  @Put(':id')
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(FileInterceptor('file', MULTER_LIMITS))
  @ResponseMessage('common.ok')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateBondDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.bonds.update(user.id, id, dto, file);
  }
}
