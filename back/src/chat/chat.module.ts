import { Module } from '@nestjs/common';
import { RealtimeStreamController } from './realtime-stream.controller';
import { StreamChannelsGuard } from './stream-channels.guard';
import { ChannelAuthService } from './channel-auth.service';
import { ChatAccess } from './chat-access.service';
import { ChatAccounts } from './chat-accounts.service';
import { ChatLoader } from './chat-loader.service';
import { ChatRealtime } from './chat-realtime.service';
import {
  AdminChatController,
  BusinessChatController,
  OrdinaryChatController,
} from './chat.controllers';
import { ChatsService } from './chats.service';
import { MessagesService } from './messages.service';

/** Tenant <-> owner conversations per unit, admin chats, and the private realtime channels. */
@Module({
  controllers: [
    BusinessChatController,
    OrdinaryChatController,
    AdminChatController,
    RealtimeStreamController,
  ],
  providers: [
    ChatAccess,
    ChatAccounts,
    ChatLoader,
    ChatRealtime,
    ChatsService,
    MessagesService,
    ChannelAuthService,
    StreamChannelsGuard,
  ],
})
export class ChatModule {}
