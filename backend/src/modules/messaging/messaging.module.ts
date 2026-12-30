import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MessagingController } from './controllers/messaging.controller';
import { DevicesController } from './devices/devices.controller';
import { DevicesService } from './devices/devices.service';
import { MessagingGateway } from './gateways/messaging.gateway';
import { ConversationsService } from './services/conversations.service';
import { MessagesService } from './services/messages.service';
import { PresenceService } from './services/presence.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [DevicesController, MessagingController],
  providers: [
    DevicesService,
    PresenceService,
    MessagingGateway,
    ConversationsService,
    MessagesService,
  ],
  exports: [
    DevicesService,
    PresenceService,
    MessagingGateway,
    ConversationsService,
    MessagesService,
  ],
})
export class MessagingModule {}
