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
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { AddMenuDto, UpdateMenuDto, UpdateRankingDto } from './menu.dto';
import { MenusService } from './menus.service';

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class MenusController {
  constructor(private readonly service: MenusService) {}

  @Get('settings/menu/index/:type')
  @ResponseMessage('Data displayed successfully')
  tree(@Param('type') type: string) {
    return this.service.tree(type);
  }

  @Get('admin/settings/menu/index/:type')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  adminTree(@Param('type') type: string) {
    return this.service.tree(type);
  }

  @Post('admin/settings/menu/add')
  @AdminAuth()
  @ResponseMessage('Data created successfully')
  add(@Body() dto: AddMenuDto) {
    return this.service.add(dto);
  }

  @Post('admin/settings/menu/update/:id')
  @HttpCode(200)
  @AdminAuth()
  @ResponseMessage('Update data successfully')
  update(@Param('id') id: string, @Body() dto: UpdateMenuDto) {
    return this.service.update(id, dto);
  }

  @Post('admin/settings/menu/updateRanking')
  @HttpCode(200)
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  updateRanking(@Body() dto: UpdateRankingDto) {
    return this.service.updateRanking(dto);
  }

  @Delete('admin/settings/menu/delete/:id')
  @AdminAuth()
  @ResponseMessage('Data deleted successfully')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
