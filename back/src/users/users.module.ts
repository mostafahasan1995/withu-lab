import { Module } from '@nestjs/common';
import { AdminUsersController } from './admin-users.controller';
import {
  BusinessProfileController,
  PublicBusinessProfileController,
} from './business-profile.controller';
import { BusinessUsersService } from './business-users.service';
import { OrdinaryProfileController } from './ordinary-profile.controller';
import { OrdinaryUsersService } from './ordinary-users.service';
import { PhoneChangeService } from './phone-change.service';

/** Profiles, phone change and admin management of business and ordinary users. */
@Module({
  controllers: [
    PublicBusinessProfileController,
    BusinessProfileController,
    OrdinaryProfileController,
    AdminUsersController,
  ],
  providers: [BusinessUsersService, OrdinaryUsersService, PhoneChangeService],
})
export class UsersModule {}
