import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { DiscoverService } from './discover.service';
import { DiscoverQueryDto } from './dto/discover.dto';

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
}
