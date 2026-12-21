import { Module } from '@nestjs/common';
import { BanksController } from './banks/banks.controller';
import { BanksService } from './banks/banks.service';
import { BannersController } from './banners/banners.controller';
import { BannersService } from './banners/banners.service';
import { ContactMessagesController } from './contact-messages/contact-messages.controller';
import { ContactMessagesService } from './contact-messages/contact-messages.service';
import { FooterController } from './footer/footer.controller';
import { FooterService } from './footer/footer.service';
import { LookupsController } from './lookups.controller';
import { LookupsService } from './lookups.service';
import { MenusController } from './menus/menus.controller';
import { MenusService } from './menus/menus.service';
import { PagesController } from './pages/pages.controller';
import { PagesService } from './pages/pages.service';
import { SitePagesController } from './site-pages/site-pages.controller';
import { SitePagesService } from './site-pages/site-pages.service';

/**
 * Site content and lookups: config data, banners, pages, the fixed site pages (terms, privacy,
 * contact), the contact form's messages, footer, menus and banks.
 */
@Module({
  controllers: [
    LookupsController,
    BannersController,
    PagesController,
    SitePagesController,
    ContactMessagesController,
    FooterController,
    MenusController,
    BanksController,
  ],
  providers: [
    LookupsService,
    BannersService,
    PagesService,
    SitePagesService,
    ContactMessagesService,
    FooterService,
    MenusService,
    BanksService,
  ],
})
export class CmsModule {}
