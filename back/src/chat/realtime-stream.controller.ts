import {
  Controller,
  MessageEvent,
  Req,
  Sse,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { ActorAuthGuard, AUTH_ACTORS } from '../auth/guards/actor-auth.guard';
import { RealtimeHub } from '../infra/realtime';
import { StreamChannelsGuard } from './stream-channels.guard';

/**
 * Server-sent events: one open stream per client, carrying the events of the channels it asks for.
 * The token goes in the `Authorization` header, so clients use a fetch based SSE client.
 */
@Controller('realtime')
@SetMetadata(AUTH_ACTORS, ['business', 'ordinary', 'admin'])
@UseGuards(ActorAuthGuard, StreamChannelsGuard)
@ApiBearerAuth()
export class RealtimeStreamController {
  constructor(private readonly hub: RealtimeHub) {}

  @Sse('stream')
  @ApiQuery({
    name: 'channels',
    description:
      'Comma separated, e.g. `private-user.<id>,private-conversation.<id>`',
  })
  stream(
    @Req() request: { streamChannels: string[] },
  ): Observable<MessageEvent> {
    return this.hub.stream(request.streamChannels);
  }
}
