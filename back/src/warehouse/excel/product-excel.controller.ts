import {
  Controller,
  Get,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import {
  IMPORT_DONE_MESSAGE,
  ProductExcelService,
} from './product-excel.service';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The two Excel routes of the old `routes/api/apiBusiness.php` closures. */
@Controller('business')
@BusinessAuth()
export class ProductExcelController {
  constructor(private readonly service: ProductExcelService) {}

  @Get('exportProduct')
  async export(@Res() res: Response): Promise<void> {
    const file = await this.service.template();
    res
      .status(200)
      .set({
        'Content-Type': XLSX,
        'Content-Disposition':
          'attachment; filename="ProductCategoriesExport.xlsx"',
      })
      .send(file);
  }

  // The old route answered with a bare `{message}`, without the usual envelope.
  @Post('importProduct')
  @UseInterceptors(FileInterceptor('file'))
  async import(
    @CurrentUser() user: User,
    @Res() res: Response,
    @UploadedFile() file?: Upload,
  ): Promise<void> {
    await this.service.import(user.id, file?.buffer);
    res.status(200).json({ message: IMPORT_DONE_MESSAGE });
  }
}
