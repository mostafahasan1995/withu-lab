import { Module } from '@nestjs/common';
import { BanksController } from './banks/banks.controller';
import { BanksService } from './banks/banks.service';
import { BannersController } from './banners/banners.controller';
import { BannersService } from './banners/banners.service';
import { FooterController } from './footer/footer.controller';
import { FooterService } from './footer/footer.service';
import { LookupsController } from './lookups.controller';
import { LookupsService } from './lookups.service';
import { MenusController } from './menus/menus.controller';
import { MenusService } from './menus/menus.service';
import { PagesController } from './pages/pages.controller';
import { PagesService } from './pages/pages.service';

/** Site content and lookups: config data, banners, pages, footer, menus and banks. */
@Module({
  controllers: [
    LookupsController,
    BannersController,
    PagesController,
    FooterController,
    MenusController,
    BanksController,
  ],
  providers: [
    LookupsService,
    BannersService,
    PagesService,
    FooterService,
    MenusService,
    BanksService,
  ],
})
export class CmsModule {}
