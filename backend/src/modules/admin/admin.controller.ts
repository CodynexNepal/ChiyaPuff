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
import { UserRole } from '@prisma/client';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AdminService } from './admin.service';
import {
  BroadcastNotificationDto,
  CreateCategoryDto,
  ModerateProblemDto,
  ModerateStoryDto,
  ResolveReportDto,
  UpdateCategoryDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
  VerifyUserDto,
} from './dto/admin.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.MODERATOR, UserRole.ADMIN, UserRole.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('analytics/overview')
  getOverview() {
    return this.adminService.getOverviewAnalytics();
  }

  @Get('users')
  listUsers(@Query() query: PaginationQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Patch('users/:id/status')
  updateUserStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(actor.id, id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Patch('users/:id/verify')
  verifyUser(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: VerifyUserDto,
  ) {
    return this.adminService.verifyUser(actor.id, id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Patch('users/:id/role')
  updateUserRole(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.adminService.updateUserRole(actor.id, actor.role, id, dto);
  }

  @Get('proposals')
  listProposals(@Query() query: PaginationQueryDto) {
    return this.adminService.listProposals(query);
  }

  @Get('meetups')
  listMeetups(@Query() query: PaginationQueryDto) {
    return this.adminService.listMeetups(query);
  }

  @Get('stories')
  listStories(@Query() query: PaginationQueryDto) {
    return this.adminService.listStories(query);
  }

  @Patch('stories/:id/moderate')
  moderateStory(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: ModerateStoryDto,
  ) {
    return this.adminService.moderateStory(actor.id, id, dto);
  }

  @Get('problems')
  listProblems(@Query() query: PaginationQueryDto) {
    return this.adminService.listProblems(query);
  }

  @Patch('problems/:id/moderate')
  moderateProblem(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: ModerateProblemDto,
  ) {
    return this.adminService.moderateProblem(actor.id, id, dto);
  }

  @Delete('comments/:id')
  deleteComment(@CurrentUser() actor: AuthUser, @Param('id') id: string) {
    return this.adminService.deleteComment(actor.id, id);
  }

  @Get('reports')
  listReports(@Query() query: PaginationQueryDto) {
    return this.adminService.listReports(query);
  }

  @Patch('reports/:id/resolve')
  resolveReport(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: ResolveReportDto,
  ) {
    return this.adminService.resolveReport(actor.id, id, dto);
  }

  @Get('categories')
  listCategories() {
    return this.adminService.listCategories();
  }

  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Post('categories')
  createCategory(@CurrentUser() actor: AuthUser, @Body() dto: CreateCategoryDto) {
    return this.adminService.createCategory(actor.id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Patch('categories/:id')
  updateCategory(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.adminService.updateCategory(actor.id, id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Post('notifications/broadcast')
  broadcast(@CurrentUser() actor: AuthUser, @Body() dto: BroadcastNotificationDto) {
    return this.adminService.broadcastNotification(actor.id, dto);
  }

  @Get('audit-logs')
  listAuditLogs(@Query() query: PaginationQueryDto) {
    return this.adminService.listAuditLogs(query);
  }

  @Get('queues')
  getQueueStats() {
    return this.adminService.getQueueStats();
  }
}
