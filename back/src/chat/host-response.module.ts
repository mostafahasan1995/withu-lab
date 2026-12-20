import { Module } from '@nestjs/common';
import { HostResponseService } from './host-response.service';

/** The host response rate and time, shared by the public unit page and the public host profile. */
@Module({
  providers: [HostResponseService],
  exports: [HostResponseService],
})
export class HostResponseModule {}
