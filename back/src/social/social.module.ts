import { Module } from '@nestjs/common';
import { CommentsController } from './comments/comments.controller';
import { CommentsService } from './comments/comments.service';
import { ComplaintsController } from './complaints/complaints.controller';
import { ComplaintsService } from './complaints/complaints.service';
import { ReasonsService } from './complaints/reasons.service';
import { FavoritesController } from './favorites/favorites.controller';
import { FavoritesService } from './favorites/favorites.service';
import { BusinessReviewsService } from './reviews/business-reviews.service';
import { ReviewsController } from './reviews/reviews.controller';
import { StayReviewsService } from './reviews/stay-reviews.service';
import { UnitReviewsService } from './reviews/unit-reviews.service';

/** What tenants write: reviews, complaints, favorite lists and comments. */
@Module({
  controllers: [
    ReviewsController,
    ComplaintsController,
    FavoritesController,
    CommentsController,
  ],
  providers: [
    UnitReviewsService,
    BusinessReviewsService,
    StayReviewsService,
    ComplaintsService,
    ReasonsService,
    FavoritesService,
    CommentsService,
  ],
})
export class SocialModule {}
