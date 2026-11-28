import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { REALTIME_PUBLISHER } from '../infra/realtime/realtime-publisher';
import type { RealtimePublisher } from '../infra/realtime/realtime-publisher';
import { PrismaService } from '../prisma/prisma.service';

export interface HealthStatus {
  /** `degraded` when Redis is down: the API still works, but realtime reaches this instance only. */
  status: 'ok' | 'degraded';
  database: 'up';
  redis: 'up' | 'down' | 'not_used';
}

@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REALTIME_PUBLISHER) private readonly realtime: RealtimePublisher,
  ) {}

  @Get()
  async check(): Promise<HealthStatus> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('common.database_unavailable');
    }
    const redis = await this.redis();
    return {
      status: redis === 'down' ? 'degraded' : 'ok',
      database: 'up',
      redis,
    };
  }

  private async redis(): Promise<HealthStatus['redis']> {
    if (!this.realtime.ping) {
      return 'not_used';
    }
    try {
      await this.realtime.ping();
      return 'up';
    } catch {
      return 'down';
    }
  }
}
