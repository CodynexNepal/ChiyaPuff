import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  CancelMeetupDto,
  ConfirmAttendanceDto,
  ListMeetupsQueryDto,
  MeetupFeedbackDto,
  RescheduleMeetupDto,
} from './dto/meetups.dto';
import { MeetupsService } from './meetups.service';

@ApiTags('Meetups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('meetups')
export class MeetupsController {
  constructor(private readonly meetupsService: MeetupsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListMeetupsQueryDto) {
    return this.meetupsService.list(user.id, query);
  }

  @Get(':id')
  getById(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.meetupsService.getById(user.id, id);
  }

  @Patch(':id/reschedule')
  reschedule(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RescheduleMeetupDto,
  ) {
    return this.meetupsService.reschedule(user.id, id, dto);
  }

  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CancelMeetupDto,
  ) {
    return this.meetupsService.cancel(user.id, id, dto);
  }

  @Post(':id/confirm-attendance')
  confirmAttendance(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ConfirmAttendanceDto,
  ) {
    return this.meetupsService.confirmAttendance(user.id, id, dto);
  }

  @Post(':id/feedback')
  submitFeedback(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: MeetupFeedbackDto,
  ) {
    return this.meetupsService.submitFeedback(user.id, id, dto);
  }
}
