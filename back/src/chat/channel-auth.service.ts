import { ForbiddenException, Injectable } from '@nestjs/common';
import { canJoinChannel, parseChannel } from './channel-access';
import { ChatAccess } from './chat-access.service';
import { ChatActor } from './chat-actor';

/** Throws 403 unless the actor may listen to the private channel. */
@Injectable()
export class ChannelAuthService {
  constructor(private readonly access: ChatAccess) {}

  async authorize(actor: ChatActor, channelName: string): Promise<void> {
    const channel = parseChannel(channelName);
    const participants =
      channel?.kind === 'conversation'
        ? await this.access.participantsOf(channel.id)
        : [];
    if (
      !channel ||
      !participants ||
      !canJoinChannel(channel, actor, participants)
    ) {
      throw new ForbiddenException();
    }
  }
}
