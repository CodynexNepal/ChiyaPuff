import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { DiscoverService } from './discover.service';
import { DiscoverQueryDto, SynergyQueryDto } from './dto/discover.dto';

@ApiTags('Discover')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('discover')
export class DiscoverController {
  constructor(private readonly discoverService: DiscoverService) {}

  @Get()
  discover(@CurrentUser() user: AuthUser, @Query() query: DiscoverQueryDto) {
    return this.discoverService.discover(user.id, query);
  }

  @Get('suggested')
  suggested(@CurrentUser() user: AuthUser) {
    return this.discoverService.suggested(user.id);
  }

  @Get('synergy')
  synergy(@CurrentUser() user: AuthUser, @Query() query: SynergyQueryDto) {
    return this.discoverService.synergy(user.id, query);
  }

  @Post('dismiss/:targetId')
  dismiss(@CurrentUser() user: AuthUser, @Param('targetId') targetId: string) {
    return this.discoverService.dismissSuggestion(user.id, targetId);
  }
}
