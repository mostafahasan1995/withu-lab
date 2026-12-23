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
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import { toPageRequest } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as UploadedFileData } from '../../common/storage/file-storage';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { User } from '../../generated/prisma/client';
import { searchText } from '../common/list-query';
import { MULTER_LIMITS } from '../common/uploads';
import { requestLang, sendXlsx } from '../common/xlsx-response';
import { InvoiceExcelService } from '../invoices/invoice-excel.service';
import { AccountingSettingsService } from '../settings/accounting-settings.service';
import { CostCentersService } from './cost-centers.service';
import {
  AddCostCenterDto,
  AddFixedAssetDto,
  FixedAssetsCategoryDto,
  GeneralSettingsDto,
  PaymentAccountSettingsDto,
  PledgeDto,
  UpdateCostCenterDto,
  UpdateFixedAssetDto,
} from './dto/misc.dto';
import { FixedAssetsService } from './fixed-assets.service';
import { PledgesService } from './pledges.service';
import { ReferenceDataService } from './reference-data.service';

const BASE = 'business/ERP/Accounting';
const PLEDGE_MESSAGE = 'The operation was successful.';
const IMAGE = FileInterceptor('image', MULTER_LIMITS);

/** Pledges (custody). */
@ApiTags('Accounting / Pledges')
@Controller(`${BASE}/pledge`)
@BusinessAuth()
export class PledgesController {
  constructor(private readonly pledges: PledgesService) {}

  @Post()
  @HttpCode(200)
  @ResponseMessage(PLEDGE_MESSAGE)
  store(@CurrentUser() user: User, @Body() dto: PledgeDto) {
    return this.pledges.create(user.id, dto);
  }

  @Get()
  @ResponseMessage(PLEDGE_MESSAGE)
  index(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: unknown,
  ) {
    return this.pledges.index(user.id, page, searchText(search));
  }

  @Get(':id')
  @ResponseMessage(PLEDGE_MESSAGE)
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.pledges.show(user.id, id);
  }

  @Delete(':id')
  @ResponseMessage(PLEDGE_MESSAGE)
  async remove(@CurrentUser() user: User, @Param('id') id: string) {
    await this.pledges.delete(user.id, id);
    return null;
  }
}

@ApiTags('Accounting / Fixed assets')
@Controller(`${BASE}/fixedAssetsCategory`)
@BusinessAuth()
export class FixedAssetsCategoryController {
  constructor(private readonly assets: FixedAssetsService) {}

  @Get()
  @ResponseMessage('ok')
  index(@CurrentUser() user: User, @Page(0) page: PageRequest) {
    return this.assets.categories(user.id, page);
  }

  @Post()
  @HttpCode(201)
  @ResponseMessage('Data created successfully')
  store(@CurrentUser() user: User, @Body() dto: FixedAssetsCategoryDto) {
    return this.assets.addCategory(user.id, dto);
  }

  /** Answers 201 and the "created" text, like the old copy-pasted method. */
  @Put(':id')
  @HttpCode(201)
  @ResponseMessage('Data created successfully')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: FixedAssetsCategoryDto,
  ) {
    return this.assets.updateCategory(user.id, id, dto);
  }
}

@ApiTags('Accounting / Fixed assets')
@Controller(`${BASE}/fixedAssets`)
@BusinessAuth()
export class FixedAssetsController {
  constructor(private readonly assets: FixedAssetsService) {}

  @Get()
  @ResponseMessage('ok')
  index(@CurrentUser() user: User, @Page(0) page: PageRequest) {
    return this.assets.assets(user.id, page);
  }

  @Post()
  @HttpCode(201)
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(IMAGE)
  @ResponseMessage('Data created successfully')
  store(
    @CurrentUser() user: User,
    @Body() dto: AddFixedAssetDto,
    @UploadedFile() image?: UploadedFileData,
  ) {
    return this.assets.addAsset(user.id, dto, image);
  }

  /** Answers 201 and the "created" text, like the old copy-pasted method. */
  @Put(':id')
  @HttpCode(201)
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(IMAGE)
  @ResponseMessage('Data created successfully')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateFixedAssetDto,
    @UploadedFile() image?: UploadedFileData,
  ) {
    return this.assets.updateAsset(user.id, id, dto, image);
  }
}

@ApiTags('Accounting / Settings')
@Controller(`${BASE}/settings`)
@BusinessAuth()
export class AccountingSettingsController {
  constructor(private readonly settings: AccountingSettingsService) {}

  @Get('general-settings')
  @ResponseMessage('General settings retrieved successfully.')
  getGeneral(@CurrentUser() user: User) {
    return this.settings.getGeneral(user.id);
  }

  @Post('general-settings')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(FileInterceptor('signature', MULTER_LIMITS))
  @ResponseMessage('General settings updated successfully.')
  general(
    @CurrentUser() user: User,
    @Body() dto: GeneralSettingsDto,
    @UploadedFile() signature?: UploadedFileData,
  ) {
    return this.settings.saveGeneral(user.id, dto, signature);
  }

  @Post('salesAndReturnPolicy')
  @HttpCode(200)
  @ResponseMessage('General settings updated successfully.')
  policy(
    @CurrentUser() user: User,
    @Body('sales_and_return_policy') policy?: unknown,
  ) {
    return this.settings.savePolicy(user.id, policy);
  }

  @Get('payment-account')
  @ResponseMessage('Payment account settings retrieved successfully.')
  paymentAccounts(@CurrentUser() user: User) {
    return this.settings.paymentAccounts(user.id, requestLang());
  }

  @Put('payment-account/update')
  @UseValidationStyle('laravel')
  @ResponseMessage('Payment account settings updated successfully')
  updatePaymentAccounts(
    @CurrentUser() user: User,
    @Body() dto: PaymentAccountSettingsDto,
  ) {
    return this.settings.updatePaymentAccounts(user.id, dto, requestLang());
  }
}

/** `per_page` above 0 paginates, anything else lists all (old `CostCenterController::getPerPage`). */
const costCenterPage = (request: Request, lang: string): PageRequest => {
  const requested = Number(request.query.per_page);
  const perPage =
    Number.isFinite(requested) && requested > 0 ? Math.trunc(requested) : 0;
  return toPageRequest(
    { ...request.query, per_page: String(perPage) },
    `${request.protocol}://${request.get('host')}${request.originalUrl.split('?')[0]}`,
    lang,
    0,
  );
};

@ApiTags('Accounting / Cost centers')
@Controller(`${BASE}/cost-center`)
@BusinessAuth()
export class CostCentersController {
  constructor(private readonly centers: CostCentersService) {}

  @Get()
  @ResponseMessage('Cost centers retrieved successfully.')
  index(@CurrentUser() user: User, @Req() request: Request) {
    return this.centers.index(user.id, costCenterPage(request, requestLang()));
  }

  @Post()
  @HttpCode(201)
  @ResponseMessage('Cost center added successfully.')
  add(
    @CurrentUser() user: User,
    @Body() dto: AddCostCenterDto,
    @Req() request: Request,
  ) {
    return this.centers.add(
      user.id,
      dto,
      costCenterPage(request, requestLang()),
    );
  }

  @Put([':id', ''])
  @ResponseMessage('Cost center updated successfully.')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string | undefined,
    @Body() dto: UpdateCostCenterDto,
    @Req() request: Request,
  ) {
    return this.centers.update(
      user.id,
      id,
      dto,
      costCenterPage(request, requestLang()),
    );
  }

  @Delete([':id', ''])
  @ResponseMessage('Cost center deleted successfully.')
  remove(
    @CurrentUser() user: User,
    @Param('id') id: string | undefined,
    @Req() request: Request,
  ) {
    return this.centers.delete(
      user.id,
      id,
      costCenterPage(request, requestLang()),
    );
  }
}

/** Routes the old API kept at the root of the business area: tax rates and an invoice export. */
@ApiTags('Accounting / Taxes')
@Controller('business')
@BusinessAuth()
export class TaxesController {
  constructor(
    private readonly reference: ReferenceDataService,
    private readonly excel: InvoiceExcelService,
  ) {}

  @Get('taxes')
  @ResponseMessage('Data displayed successfully')
  taxes() {
    return this.reference.taxes();
  }

  /** Leftover route of the old API: the same export as `accountingInvoice/export`. */
  @Get('export')
  async export(@CurrentUser() user: User, @Res() res: Response) {
    sendXlsx(res, await this.excel.exportInvoices(user.id));
  }
}
