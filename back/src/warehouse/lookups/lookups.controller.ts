import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import {
  AddCategoryDto,
  BrandDto,
  BrandUpdateDto,
  SupplierDto,
  SupplierUpdateDto,
  UnitDto,
  UpdateCategoryDto,
} from './lookup.dto';
import { LookupsService } from './lookups.service';

const DONE = 'common.ok';
const CREATED = 'Data created successfully';
/** Every list of the inventory lookups returns all rows unless `per_page` is sent. */
const ALL = 0;

/** The category routes exist twice in the old API: under `business/` and under `business/ERP/Inventory/`. */
@Controller([
  'business/productCategory',
  'business/ERP/Inventory/productCategory',
])
@BusinessAuth()
export class ProductCategoriesController {
  constructor(private readonly service: LookupsService) {}

  @Post()
  @ResponseMessage(CREATED)
  create(@CurrentUser() user: User, @Body() dto: AddCategoryDto) {
    return this.service.createCategory(user.id, dto);
  }

  @Put(':id')
  @ResponseMessage(DONE)
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.service.updateCategory(user.id, id, dto);
  }

  @Delete(':id')
  @ResponseMessage(DONE)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.removeCategory(user.id, id);
  }

  /** `search`: the name or the readable id. */
  @Get()
  @ResponseMessage('ok')
  list(
    @CurrentUser() user: User,
    @Page(ALL) page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.service.listCategories(user.id, page, search);
  }
}

// The old `GET {id}` route of brands, units and suppliers has no controller method (always 500): not ported.

@Controller('business/ERP/Inventory/productBrand')
@BusinessAuth()
export class ProductBrandsController {
  constructor(private readonly service: LookupsService) {}

  /** `search`: the name, the description or the readable id. */
  @Get()
  @ResponseMessage('ok')
  list(
    @CurrentUser() user: User,
    @Page(ALL) page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.service.listBrands(user.id, page, search);
  }

  @Post()
  @ResponseMessage(CREATED)
  @UseInterceptors(FileInterceptor('image'))
  create(
    @CurrentUser() user: User,
    @Body() dto: BrandDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.createBrand(user.id, dto, image);
  }

  @Put(':id')
  @ResponseMessage(DONE)
  @UseInterceptors(FileInterceptor('image'))
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: BrandUpdateDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.updateBrand(user.id, id, dto, image);
  }

  @Delete(':id')
  @ResponseMessage(DONE)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.removeBrand(user.id, id);
  }
}

@Controller('business/ERP/Inventory/productUnit')
@BusinessAuth()
export class ProductUnitsController {
  constructor(private readonly service: LookupsService) {}

  /** `search`: the name, the symbol (short name) or the readable id. */
  @Get()
  @ResponseMessage('ok')
  list(
    @CurrentUser() user: User,
    @Page(ALL) page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.service.listUnits(user.id, page, search);
  }

  @Post()
  @ResponseMessage(CREATED)
  create(@CurrentUser() user: User, @Body() dto: UnitDto) {
    return this.service.createUnit(user.id, dto);
  }

  @Put(':id')
  @ResponseMessage(DONE)
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UnitDto,
  ) {
    return this.service.updateUnit(user.id, id, dto);
  }

  @Delete(':id')
  @ResponseMessage(DONE)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.removeUnit(user.id, id);
  }
}

@Controller('business/ERP/Inventory/supplier')
@BusinessAuth()
export class SuppliersController {
  constructor(private readonly service: LookupsService) {}

  /** `search`: name, company, phone, email, address or the readable id. */
  @Get()
  @ResponseMessage('ok')
  list(
    @CurrentUser() user: User,
    @Page(ALL) page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.service.listSuppliers(user.id, page, search);
  }

  @Post()
  @ResponseMessage(CREATED)
  create(@CurrentUser() user: User, @Body() dto: SupplierDto) {
    return this.service.createSupplier(user.id, dto);
  }

  @Put(':id')
  @ResponseMessage(DONE)
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: SupplierUpdateDto,
  ) {
    return this.service.updateSupplier(user.id, id, dto);
  }

  @Delete(':id')
  @ResponseMessage(DONE)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.removeSupplier(user.id, id);
  }
}
