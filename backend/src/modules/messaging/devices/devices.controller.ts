import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthUser, CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RateLimit } from '../../../common/decorators/rate-limit.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto, RevokeOtherSessionsDto } from './dto/devices.dto';

@ApiTags('Messaging Devices & Sessions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('messaging/devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @RateLimit({ name: 'device-register', capacity: 10, refillPerSecond: 0.2, keyBy: 'user' })
  @Post('register')
  registerDevice(
    @CurrentUser() user: AuthUser,
    @Body() dto: RegisterDeviceDto,
    @Req() req: Request,
  ) {
    const ip = req.ip || req.socket?.remoteAddress;
    const ua = req.headers['user-agent'];
    return this.devicesService.registerDevice(user.id, dto, ip, ua);
  }

  @Get()
  listDevices(@CurrentUser() user: AuthUser) {
    return this.devicesService.listDevices(user.id);
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser) {
    return this.devicesService.listSessions(user.id);
  }

  @Delete(':deviceId')
  revokeDevice(@CurrentUser() user: AuthUser, @Param('deviceId') deviceId: string) {
    return this.devicesService.revokeDevice(user.id, deviceId);
  }

  @Delete('sessions/:sessionId')
  revokeSession(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    return this.devicesService.revokeSession(user.id, sessionId);
  }

  @Post('sessions/revoke-others')
  revokeOtherSessions(
    @CurrentUser() user: AuthUser,
    @Body() dto: RevokeOtherSessionsDto,
  ) {
    return this.devicesService.revokeOtherSessions(user.id, dto.currentDeviceId);
  }
}
