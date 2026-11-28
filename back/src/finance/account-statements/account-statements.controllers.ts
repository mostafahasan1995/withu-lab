import { Controller, Get, Query } from '@nestjs/common';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { filterText, MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import {
  AccountStatementsService,
  type StatementFilters,
} from './account-statements.service';

const filtersOf = (query: Record<string, unknown>): StatementFilters => ({
  phone: filterText(query.phone),
  unique_reservation: filterText(query.unique_reservation),
  from: filterText(query.from),
  to: filterText(query.to),
});

/** The logged-in lessor's account statements. */
@Controller('business/accountStatements')
@BusinessAuth()
export class BusinessAccountStatementsController {
  constructor(private readonly statements: AccountStatementsService) {}

  @Get('myAccountStatements')
  @ResponseMessage(MSG.ok)
  mine(@Query() query: Record<string, unknown>, @CurrentUser() user: User) {
    return this.statements.list(user.id, filtersOf(query));
  }
}

/** Every lessor's account statements (the old route ran the lessor query without a filter). */
@Controller('admin/accountStatements')
@AdminAuth()
export class AdminAccountStatementsController {
  constructor(private readonly statements: AccountStatementsService) {}

  @Get('all')
  @ResponseMessage(MSG.ok)
  all(@Query() query: Record<string, unknown>) {
    return this.statements.list(null, filtersOf(query));
  }
}
