import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { CommentsController } from './comments/comments.controller';
import { CommentsService } from './comments/comments.service';
import { ComplaintsController } from './complaints/complaints.controller';
import { ComplaintsService } from './complaints/complaints.service';
import { ReasonsService } from './complaints/reasons.service';
import { FavoriteListsController } from './favorites/favorite-lists.controller';
import { FavoriteListsService } from './favorites/favorite-lists.service';
import { FavoritesController } from './favorites/favorites.controller';
import { FavoritesService } from './favorites/favorites.service';
import { BusinessReviewsService } from './reviews/business-reviews.service';
import { ReviewsController } from './reviews/reviews.controller';
import { StayReviewsService } from './reviews/stay-reviews.service';
import { UnitReviewsService } from './reviews/unit-reviews.service';

/**
 * What tenants write: reviews, complaints, favorite lists and comments. The favourite lists of
 * the web answer their units as the stay cards of CatalogModule.
 */
@Module({
  imports: [CatalogModule],
  controllers: [
    ReviewsController,
    ComplaintsController,
    FavoritesController,
    FavoriteListsController,
    CommentsController,
  ],
  providers: [
    UnitReviewsService,
    BusinessReviewsService,
    StayReviewsService,
    ComplaintsService,
    ReasonsService,
    FavoritesService,
    FavoriteListsService,
    CommentsService,
  ],
})
export class SocialModule {}
