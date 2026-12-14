import { Module } from '@nestjs/common';
import { HostResponseModule } from '../chat/host-response.module';
import { AdminUsersController } from './admin-users.controller';
import {
  BusinessProfileController,
  PublicBusinessProfileController,
} from './business-profile.controller';
import { BusinessRegisterController } from './business-register.controller';
import { BusinessRegisterService } from './business-register.service';
import { BusinessUsersService } from './business-users.service';
import { OrdinaryProfileController } from './ordinary-profile.controller';
import { OrdinaryUsersService } from './ordinary-users.service';
import { PhoneChangeService } from './phone-change.service';

/** Profiles, provider sign-up, phone change and admin management of business and ordinary users. */
@Module({
  imports: [HostResponseModule],
  controllers: [
    PublicBusinessProfileController,
    BusinessProfileController,
    BusinessRegisterController,
    OrdinaryProfileController,
    AdminUsersController,
  ],
  providers: [
    BusinessUsersService,
    BusinessRegisterService,
    OrdinaryUsersService,
    PhoneChangeService,
  ],
})
export class UsersModule {}
