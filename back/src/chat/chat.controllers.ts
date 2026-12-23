import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  AdminAuth,
  BusinessAuth,
  OrdinaryAuth,
} from '../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import type { UploadedFile as Upload } from '../common/storage/file-storage';
import { Member } from './chat-actor';
import type { ChatActor } from './chat-actor';
import {
  CreateChatDto,
  ReadMessagesDto,
  SendMessageDto,
  TypingDto,
} from './chat.dto';
import { ChatsService } from './chats.service';
import { MessagesService } from './messages.service';

const MEDIA = FileInterceptor('media', {
  limits: { fileSize: 20 * 1024 * 1024 },
});

/** Routes the three actors share; each actor's controller adds its own prefix and guard. */
abstract class ChatRoutes {
  constructor(
    protected readonly chats: ChatsService,
    protected readonly messages: MessagesService,
  ) {}

  @Get(':chat_id')
  @ResponseMessage('ok')
  show(
    @Member() actor: ChatActor,
    @Param('chat_id') chatId: string,
    @Page(0) page: PageRequest,
    @Query('sort') sort = 'asc',
  ) {
    return this.chats.show(actor, chatId, sort, page);
  }

  @Post('typing')
  @HttpCode(200)
  @ResponseMessage('ok')
  typing(@Member() actor: ChatActor, @Body() dto: TypingDto) {
    return this.chats.typing(actor, dto.chat_id, dto.is_typing);
  }

  @Post('send')
  @HttpCode(200)
  @ResponseMessage('ok')
  @UseInterceptors(MEDIA)
  send(
    @Member() actor: ChatActor,
    @Body() dto: SendMessageDto,
    @UploadedFile() media?: Upload,
  ) {
    return this.messages.send(actor, dto, media);
  }

  @Post(':chat_id/read')
  @HttpCode(200)
  @ResponseMessage('ok')
  read(
    @Member() actor: ChatActor,
    @Param('chat_id') chatId: string,
    @Body() dto: ReadMessagesDto,
  ) {
    return this.messages.read(actor, chatId, dto.ids);
  }

  @Put(':chat_id/updateReadStatus')
  @ResponseMessage('ok')
  updateReadStatus(
    @Member() actor: ChatActor,
    @Param('chat_id') chatId: string,
  ) {
    return this.chats.markRead(actor, chatId);
  }
}

@Controller('business/chats')
@BusinessAuth()
export class BusinessChatController extends ChatRoutes {
  constructor(chats: ChatsService, messages: MessagesService) {
    super(chats, messages);
  }

  @Get()
  @ResponseMessage('ok')
  @UseInterceptors(ProblemOnErrorInterceptor)
  index(
    @Member() actor: ChatActor,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.chats.index(actor, page, search || undefined);
  }

  // The business inbox (design A17) can delete a conversation, like the ordinary side.
  @Delete(':chat_id')
  @ResponseMessage('ok')
  remove(@Member() actor: ChatActor, @Param('chat_id') chatId: string) {
    return this.chats.remove(actor, chatId);
  }
}

@Controller('ordinaries/chats')
@OrdinaryAuth()
export class OrdinaryChatController extends ChatRoutes {
  constructor(chats: ChatsService, messages: MessagesService) {
    super(chats, messages);
  }

  @Get()
  @ResponseMessage('ok')
  @UseInterceptors(ProblemOnErrorInterceptor)
  index(
    @Member() actor: ChatActor,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.chats.index(actor, page, search || undefined);
  }

  @Post()
  @HttpCode(200)
  @ResponseMessage('ok')
  @UseInterceptors(MEDIA)
  create(
    @Member() actor: ChatActor,
    @Body() dto: CreateChatDto,
    @UploadedFile() media?: Upload,
  ) {
    return this.chats.openForUnit(actor, dto, media);
  }

  @Delete(':chat_id')
  @ResponseMessage('ok')
  remove(@Member() actor: ChatActor, @Param('chat_id') chatId: string) {
    return this.chats.remove(actor, chatId);
  }
}

@Controller('admin/chats')
@AdminAuth()
export class AdminChatController extends ChatRoutes {
  constructor(chats: ChatsService, messages: MessagesService) {
    super(chats, messages);
  }

  @Delete(':chat_id')
  @ResponseMessage('ok')
  remove(@Member() actor: ChatActor, @Param('chat_id') chatId: string) {
    return this.chats.remove(actor, chatId);
  }
}
