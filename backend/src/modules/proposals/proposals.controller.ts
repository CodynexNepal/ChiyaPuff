import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  CounterProposalDto,
  CreateProposalDto,
  ListProposalsQueryDto,
  ProposalActionNoteDto,
} from './dto/proposals.dto';
import { ProposalsService } from './proposals.service';

@ApiTags('Proposals')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('proposals')
export class ProposalsController {
  constructor(private readonly proposalsService: ProposalsService) {}

  @RateLimit({ name: 'proposal-create', capacity: 10, refillPerSecond: 0.2, keyBy: 'user' })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProposalDto) {
    return this.proposalsService.create(user.id, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListProposalsQueryDto) {
    return this.proposalsService.list(user.id, query);
  }

  @Get(':id')
  getById(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.proposalsService.getById(user.id, id);
  }

  @Post(':id/accept')
  accept(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ProposalActionNoteDto,
  ) {
    return this.proposalsService.accept(user.id, id, dto.note);
  }

  @Post(':id/reject')
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ProposalActionNoteDto,
  ) {
    return this.proposalsService.reject(user.id, id, dto.note);
  }

  @Post(':id/counter')
  counter(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CounterProposalDto,
  ) {
    return this.proposalsService.counter(user.id, id, dto);
  }

  @Post(':id/confirm')
  confirm(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.proposalsService.confirm(user.id, id);
  }

  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ProposalActionNoteDto,
  ) {
    return this.proposalsService.cancel(user.id, id, dto.note);
  }
}
