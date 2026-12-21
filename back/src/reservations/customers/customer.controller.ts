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
} from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { filterText, MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { AddCustomerDto, UpdateCustomerDto } from './customer.dto';
import { CustomerService } from './customer.service';

/** The lessor's customer list (`business/CustomerList`). */
@Controller('business/CustomerList')
@BusinessAuth()
export class CustomerController {
  constructor(private readonly customers: CustomerService) {}

  @Post('add')
  @ResponseMessage(MSG.created)
  add(@Body() dto: AddCustomerDto, @CurrentUser() user: User) {
    return this.customers.add(user.id, dto);
  }

  @Get('show/:id')
  @ResponseMessage(MSG.displayed)
  show(@Param('id') id: string, @CurrentUser() user: User) {
    return this.customers.reservations(user.id, id);
  }

  /** `q`: part of the name, company, phone, identity number or readable number. */
  @Get('FiltersAndSearch')
  @ResponseMessage(MSG.ok)
  filtered(
    @Query('type') type: unknown,
    @Query('q') q: unknown,
    @Page() page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.customers.filtered(
      user.id,
      filterText(type),
      page,
      filterText(q),
    );
  }

  /** `per_page` 0 (the default) answers a plain array. */
  @Get('search')
  @ResponseMessage(MSG.ok)
  search(
    @Query() query: Record<string, unknown>,
    @Page(0) page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.customers.search(
      user.id,
      {
        phone: filterText(query.phone),
        type: filterText(query.type),
        tax_number: filterText(query.tax_number),
        type_account: filterText(query.type_account),
        q: filterText(query.q),
      },
      page,
    );
  }

  @Get('all')
  @ResponseMessage(MSG.ok)
  all(@CurrentUser() user: User) {
    return this.customers.all(user.id);
  }

  @Put('updateCustomerInfo/:user_ordinary_id')
  @ResponseMessage(MSG.updated)
  @HttpCode(200)
  update(
    @Param('user_ordinary_id') ordinaryId: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() user: User,
  ) {
    return this.customers.update(user.id, ordinaryId, dto);
  }

  @Delete(':user_ordinary_id')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  remove(
    @Param('user_ordinary_id') ordinaryId: string,
    @CurrentUser() user: User,
  ) {
    return this.customers.remove(user.id, ordinaryId);
  }
}
