import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UpsertProfileDto } from './dto/profiles.dto';
import { ProfilesService } from './profiles.service';

@ApiTags('Profiles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('profiles')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get('me')
  getMyProfile(@CurrentUser() user: AuthUser) {
    return this.profilesService.getProfile(user.id, user.id);
  }

  @Get('me/analytics')
  getMyAnalytics(@CurrentUser() user: AuthUser) {
    return this.profilesService.getMyAnalytics(user.id);
  }

  @Get(':userId')
  getProfile(@CurrentUser() user: AuthUser, @Param('userId') targetUserId: string) {
    return this.profilesService.getProfile(user.id, targetUserId);
  }

  @Put('me')
  updateMyProfile(@CurrentUser() user: AuthUser, @Body() dto: UpsertProfileDto) {
    return this.profilesService.updateProfile(user.id, dto, false);
  }

  @Post('me/onboarding')
  completeOnboarding(@CurrentUser() user: AuthUser, @Body() dto: UpsertProfileDto) {
    return this.profilesService.updateProfile(user.id, dto, true);
  }
}
