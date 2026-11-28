import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { OrdinaryAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { UserOrdinary } from '../../generated/prisma/client';
import { notFoundData } from '../../infra/http/problems';
import { AddFavoriteDto, AddNoteDto, UpdateFavoriteDto } from './favorite.dto';
import { FavoritesService } from './favorites.service';

@Controller('ordinaries/favorite')
@OrdinaryAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class FavoritesController {
  constructor(private readonly service: FavoritesService) {}

  @Get('index')
  @ResponseMessage('Data displayed successfully')
  list(@CurrentUser() tenant: UserOrdinary) {
    return this.service.list(tenant.id);
  }

  @Post('add')
  @ResponseMessage('ok')
  async add(@CurrentUser() tenant: UserOrdinary, @Body() dto: AddFavoriteDto) {
    const favorite = await this.service.add(tenant.id, dto);
    if (!favorite) {
      throw notFoundData();
    }
    return favorite;
  }

  @Get('show/:id')
  @ResponseMessage('Data displayed successfully')
  show(@CurrentUser() tenant: UserOrdinary, @Param('id') id: string) {
    return this.service.show(tenant.id, id);
  }

  @Post('updateFavorite')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage('Update data successfully')
  rename(@CurrentUser() tenant: UserOrdinary, @Body() dto: UpdateFavoriteDto) {
    return this.service.rename(tenant.id, dto);
  }

  @Delete('deleteFavorite/:idFavorite')
  @ResponseMessage('Data deleted successfully')
  remove(@CurrentUser() tenant: UserOrdinary, @Param('idFavorite') id: string) {
    return this.service.remove(tenant.id, id);
  }

  @Delete('deleteUnit/:idUnit')
  @ResponseMessage('Data deleted successfully')
  removeUnit(
    @CurrentUser() tenant: UserOrdinary,
    @Param('idUnit') unitId: string,
  ) {
    return this.service.removeUnit(tenant.id, unitId);
  }

  @Post('addNote')
  @HttpCode(200)
  @ResponseMessage('Data created successfully')
  addNote(@CurrentUser() tenant: UserOrdinary, @Body() dto: AddNoteDto) {
    return this.service.addNote(tenant.id, dto);
  }
}
