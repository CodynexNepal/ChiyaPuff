import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RateLimit } from '../../../common/decorators/rate-limit.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import {
  ArchiveConversationDto,
  CreateDirectConversationDto,
  EditMessageDto,
  MuteConversationDto,
  ReactMessageDto,
  ReceiptCursorDto,
  SendMessageDto,
} from '../dto/messaging.dto';
import { ConversationsService } from '../services/conversations.service';
import { MessagesService } from '../services/messages.service';

@ApiTags('Messaging')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('messaging')
export class MessagingController {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
  ) {}

  @Post('conversations/direct')
  getOrCreateDirect(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateDirectConversationDto,
  ) {
    return this.conversations.getOrCreateDirect(user.id, dto.recipientId);
  }

  @Get('conversations')
  listConversations(
    @CurrentUser() user: AuthUser,
    @Query('archived') archived?: string,
  ) {
    return this.conversations.listConversations(user.id, archived === 'true');
  }

  @Post('conversations/:id/archive')
  archiveConversation(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ArchiveConversationDto,
  ) {
    return this.conversations.archiveConversation(user.id, id, dto.archived);
  }

  @Post('conversations/:id/mute')
  muteConversation(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: MuteConversationDto,
  ) {
    return this.conversations.muteConversation(user.id, id, dto.mutedUntil ?? null);
  }

  @Post('conversations/:id/clear')
  clearConversation(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.conversations.clearConversation(user.id, id);
  }

  @Get('conversations/:id/messages')
  listMessages(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('cursorSeq') cursorSeq?: string,
    @Query('limit') limit?: string,
  ) {
    return this.messages.listMessages(
      user.id,
      id,
      cursorSeq ? parseInt(cursorSeq, 10) : undefined,
      limit ? parseInt(limit, 10) : 30,
    );
  }

  @Get('conversations/:id/sync')
  syncSince(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('afterSeq') afterSeq?: string,
  ) {
    return this.messages.syncSince(
      user.id,
      id,
      afterSeq ? parseInt(afterSeq, 10) : 0,
    );
  }

  @RateLimit({ name: 'message-send', capacity: 30, refillPerSecond: 2, keyBy: 'user' })
  @Post('conversations/:id/messages')
  sendMessage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messages.sendMessage(user.id, id, dto);
  }

  @Post('conversations/:id/delivered')
  markDelivered(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReceiptCursorDto,
  ) {
    return this.messages.markDelivered(user.id, id, dto.upToSeq);
  }

  @Post('conversations/:id/read')
  markRead(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReceiptCursorDto,
  ) {
    return this.messages.markRead(user.id, id, dto.upToSeq);
  }

  @Patch('messages/:id')
  editMessage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: EditMessageDto,
  ) {
    return this.messages.editMessage(user.id, id, dto.body);
  }

  @Delete('messages/:id')
  deleteMessage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('scope') scope?: 'me' | 'everyone',
  ) {
    return this.messages.deleteMessage(user.id, id, scope === 'everyone' ? 'everyone' : 'me');
  }

  @Post('messages/:id/reactions')
  toggleReaction(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReactMessageDto,
  ) {
    return this.messages.toggleReaction(user.id, id, dto.emoji);
  }

  @Post('messages/:id/pin')
  togglePin(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messages.togglePin(user.id, id);
  }

  @Post('messages/:id/star')
  toggleStar(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messages.toggleStar(user.id, id);
  }
}
