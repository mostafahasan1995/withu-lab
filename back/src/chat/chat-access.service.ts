import {
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUuid } from '../common/validation/is-uuid';
import { PrismaService } from '../prisma/prisma.service';
import { ChatActor, sameActor } from './chat-actor';

/** Who may use which chat. */
@Injectable()
export class ChatAccess {
  constructor(private readonly prisma: PrismaService) {}

  /** The participants of a chat, or null when the chat does not exist (or was deleted). */
  async participantsOf(chatId: string): Promise<ChatActor[] | null> {
    if (!isUuid(chatId)) {
      return null;
    }
    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, deletedAt: null },
      select: { participants: { where: { deletedAt: null } } },
    });
    return (
      chat?.participants.map((row) => ({
        type: row.participantType,
        id: row.participantId,
      })) ?? null
    );
  }

  /**
   * 403 when the actor is not one of the participants. A missing chat gives the error
   * of `onMissing`: 404 by default, a validation error on routes with an `exists` rule.
   */
  async requireParticipant(
    chatId: string,
    actor: ChatActor,
    onMissing: () => HttpException = () =>
      new NotFoundException('infra.not_found_data'),
  ): Promise<void> {
    const participants = await this.participantsOf(chatId);
    if (!participants) {
      throw onMissing();
    }
    if (!participants.some((participant) => sameActor(participant, actor))) {
      throw new ForbiddenException();
    }
  }
}
