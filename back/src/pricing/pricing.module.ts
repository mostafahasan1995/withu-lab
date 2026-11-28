import { Module } from '@nestjs/common';
import { UNIT_PRICE_QUOTER } from '../catalog/common/unit-price-quoter';
import { AvailabilityService } from './calculator/availability.service';
import { BookingDatesService } from './calculator/booking-dates.service';
import { PriceCalculator } from './calculator/price-calculator.service';
import { PriceDataLoader } from './calculator/price-data.loader';
import { PriceController } from './calculator/price.controller';
import { PricingScheduler } from './jobs/pricing-scheduler';
import { PromotionExpiryService } from './jobs/promotion-expiry.service';
import { CouponService } from './promotions/coupon.service';
import {
  BusinessCouponCheckController,
  CouponsController,
  OrdinaryCouponCheckController,
} from './promotions/coupons.controller';
import { DealService } from './promotions/deal.service';
import { DealsController } from './promotions/deals.controller';
import { OfferService } from './promotions/offer.service';
import {
  AdminOffersController,
  OffersController,
} from './promotions/offers.controller';
import { PromotionUsageService } from './promotions/promotion-usage.service';
import { EnginePriceQuoter } from './quoter/engine-price-quoter';
import { OptionalOwner } from './snapshot/optional-owner.service';
import { PriceSnapshotService } from './snapshot/price-snapshot.service';

/**
 * Price calculation, price snapshots, coupons, offers and deals.
 * The reservations module uses `PriceCalculator`, `PriceSnapshotService` and `PromotionUsageService`.
 * It provides `UNIT_PRICE_QUOTER`, the real `discount_price` of units in lists.
 */
@Module({
  controllers: [
    PriceController,
    CouponsController,
    BusinessCouponCheckController,
    OrdinaryCouponCheckController,
    OffersController,
    AdminOffersController,
    DealsController,
  ],
  providers: [
    PriceDataLoader,
    AvailabilityService,
    BookingDatesService,
    PriceCalculator,
    PriceSnapshotService,
    OptionalOwner,
    PromotionUsageService,
    PromotionExpiryService,
    PricingScheduler,
    CouponService,
    OfferService,
    DealService,
    { provide: UNIT_PRICE_QUOTER, useClass: EnginePriceQuoter },
  ],
  exports: [
    PriceCalculator,
    PriceSnapshotService,
    PromotionUsageService,
    AvailabilityService,
    BookingDatesService,
    PriceDataLoader,
    UNIT_PRICE_QUOTER,
  ],
})
export class PricingModule {}
