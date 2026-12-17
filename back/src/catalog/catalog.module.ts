import { Module } from '@nestjs/common';
import { HostResponseModule } from '../chat/host-response.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PricingModule } from '../pricing/pricing.module';
import { BlockedDateService } from './blocked-dates/blocked-date.service';
import { BlockedDatesController } from './blocked-dates/blocked-dates.controller';
import { BusinessCalendarController } from './calendar/business-calendar.controller';
import { BusinessCalendarService } from './calendar/business-calendar.service';
import { CatalogTranslation } from './common/catalog-translation';
import { MediaService } from './common/media.service';
import { OptionalOrdinary } from './common/optional-ordinary.service';
import { References } from './common/references.service';
import { UnitAccess } from './common/unit-access.service';
import { UnitQueries } from './common/unit-queries';
import { UnitPresenter } from './common/unit.presenter';
import { CategoriesController } from './lookups/categories.controller';
import { CategoryService } from './lookups/category.service';
import { ExceptionService } from './lookups/exception.service';
import { ExceptionsController } from './lookups/exceptions.controller';
import { FeatureService } from './lookups/feature.service';
import {
  FeaturesController,
  WizardLookupsController,
} from './lookups/features.controller';
import { MainDescriptionService } from './lookups/main-description.service';
import { MainInfoController } from './lookups/main-info.controller';
import { MainInfoService } from './lookups/main-info.service';
import { SortService } from './lookups/sort.service';
import { TypeService } from './lookups/type.service';
import { TypesController } from './lookups/types.controller';
import {
  AdminPricesController,
  BusinessPricesController,
} from './prices/prices.controller';
import { PriceService } from './prices/price.service';
import {
  AdminPropertiesController,
  BusinessPropertiesController,
  PublicPropertiesController,
} from './properties/properties.controller';
import { PropertyService } from './properties/property.service';
import { UnitWizardService } from './properties/unit-wizard.service';
import { UnitSearchService } from './search/unit-search.service';
import { AdminUnitsController } from './units/admin-units.controller';
import { BusinessUnitsController } from './units/business-units.controller';
import { PublicUnitsController } from './units/public-units.controller';
import { UnitExtras } from './units/unit-extras.service';
import { UnitManagementService } from './units/unit-management.service';
import { UnitParts } from './units/unit-parts.service';
import { UnitReadService } from './units/unit-read.service';

/**
 * Properties, units (wizard, search, management), their lookups, prices and blocked dates.
 * `discount_price` comes from `UNIT_PRICE_QUOTER`, provided by `PricingModule`. The stay cards
 * (`UnitSearchService.cards`) are shared with the tenant's favourite lists (SocialModule).
 */
@Module({
  imports: [NotificationsModule, PricingModule, HostResponseModule],
  controllers: [
    // Unit search and public views
    PublicUnitsController,
    // Properties and units
    PublicPropertiesController,
    BusinessPropertiesController,
    AdminPropertiesController,
    BusinessUnitsController,
    AdminUnitsController,
    // Lookups
    WizardLookupsController,
    FeaturesController,
    CategoriesController,
    TypesController,
    MainInfoController,
    ExceptionsController,
    // Prices and blocked dates
    BusinessPricesController,
    AdminPricesController,
    BlockedDatesController,
    // Business calendar
    BusinessCalendarController,
  ],
  providers: [
    CatalogTranslation,
    MediaService,
    References,
    OptionalOrdinary,
    UnitAccess,
    UnitQueries,
    UnitPresenter,
    UnitExtras,
    UnitParts,
    UnitReadService,
    UnitManagementService,
    UnitSearchService,
    UnitWizardService,
    PropertyService,
    PriceService,
    BlockedDateService,
    BusinessCalendarService,
    SortService,
    CategoryService,
    TypeService,
    MainInfoService,
    MainDescriptionService,
    FeatureService,
    ExceptionService,
  ],
  exports: [UnitPresenter, UnitQueries, UnitSearchService],
})
export class CatalogModule {}
