import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { I18nModule } from 'nestjs-i18n';
import { AccountingModule } from './accounting/accounting.module';
import { AuthModule } from './auth/auth.module';
import { TokenService } from './auth/token/token.service';
import { CmsModule } from './cms/cms.module';
import { ExperiencesModule } from './experiences/experiences.module';
import { AllExceptionsFilter } from './common/http/all-exceptions.filter';
import { i18nOptions } from './common/i18n/i18n.options';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope.interceptor';
import {
  throttleTracker,
  type TrackedRequest,
} from './common/http/throttle-tracker';
import { ValidationStyleInterceptor } from './common/validation/validation-style.interceptor';
import { createValidationPipe } from './common/validation/create-validation-pipe';
import { validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { HrModule } from './hr/hr.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ChatModule } from './chat/chat.module';
import { CatalogModule } from './catalog/catalog.module';
import { InfraModule } from './infra/infra.module';
import { PricingModule } from './pricing/pricing.module';
import { PrismaModule } from './prisma/prisma.module';
import { SocialModule } from './social/social.module';
import { UsersModule } from './users/users.module';
import { WarehouseModule } from './warehouse/warehouse.module';
import { EInvoicesModule } from './e-invoices/e-invoices.module';
import { ZatcaModule } from './zatca/zatca.module';
import { FinanceModule } from './finance/finance.module';
import { PaymentsModule } from './payments/payments.module';
import { ReservationsModule } from './reservations/reservations.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    I18nModule.forRoot(i18nOptions),
    ThrottlerModule.forRootAsync({
      imports: [AuthModule],
      inject: [TokenService],
      useFactory: (tokens: TokenService) => ({
        throttlers: [{ ttl: 60_000, limit: 60 }],
        // One budget per client for the whole API, like Laravel's "api" limiter.
        generateKey: (_context, tracker, name) => `${name}-${tracker}`,
        // The client is the account of a valid token, else the IP (see throttle-tracker.ts).
        getTracker: (req) =>
          throttleTracker(req as TrackedRequest, (token) =>
            tokens.ownerOf(token),
          ),
      }),
    }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    HealthModule,
    AuthModule,
    UsersModule,
    NotificationsModule,
    InfraModule,
    CmsModule,
    SocialModule,
    ExperiencesModule,
    HrModule,
    WarehouseModule,
    CatalogModule,
    PricingModule,
    AccountingModule,
    ChatModule,
    ZatcaModule,
    EInvoicesModule,
    FinanceModule,
    ReservationsModule,
    PaymentsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ValidationStyleInterceptor },
  ],
})
export class AppModule {}
