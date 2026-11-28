import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthRequest } from '../auth/accounts';
import { requiredFailure } from '../accounting/common/failures';
import { ChannelAuthService } from './channel-auth.service';
import { chatActorOf } from './chat-actor';

/** Most channels one stream may listen to. */
export const MAX_STREAM_CHANNELS = 20;

/** `a, b,a` as `['a', 'b']`: trimmed, unique, capped. */
export function channelNames(raw: unknown): string[] {
  const names = typeof raw === 'string' ? raw.split(',') : [];
  return [...new Set(names.map((name) => name.trim()).filter(Boolean))].slice(
    0,
    MAX_STREAM_CHANNELS,
  );
}

/**
 * Checks every channel of `?channels=` before the stream opens: once an SSE response starts its
 * status is 200, so a refusal has to come from a guard, not from the handler.
 * The checked list is kept on `request.streamChannels`.
 */
@Injectable()
export class StreamChannelsGuard implements CanActivate {
  constructor(private readonly channels: ChannelAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<
      AuthRequest & {
        query: Record<string, unknown>;
        streamChannels?: string[];
      }
    >();
    const names = channelNames(request.query.channels);
    if (names.length === 0) {
      throw requiredFailure('channels');
    }
    const actor = chatActorOf(request.auth);
    for (const name of names) {
      await this.channels.authorize(actor, name);
    }
    request.streamChannels = names;
    return true;
  }
}
