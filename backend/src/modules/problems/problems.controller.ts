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
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  CreateProblemCommentDto,
  CreateProblemDto,
  ListProblemsQueryDto,
  ProblemInterestDto,
  UpdateProblemDto,
} from './dto/problems.dto';
import { ProblemsService } from './problems.service';

@ApiTags('Problems')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('problems')
export class ProblemsController {
  constructor(private readonly problemsService: ProblemsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProblemDto) {
    return this.problemsService.create(user.id, dto);
  }

  @Get()
  list(@Query() query: ListProblemsQueryDto) {
    return this.problemsService.list(query);
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.problemsService.getById(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateProblemDto,
  ) {
    return this.problemsService.update(user.id, id, dto);
  }

  @Post(':id/resolve')
  resolve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.problemsService.resolve(user.id, id);
  }

  @Post(':id/interest')
  expressInterest(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ProblemInterestDto,
  ) {
    return this.problemsService.expressInterest(user.id, id, dto);
  }

  @Delete(':id/interest')
  withdrawInterest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.problemsService.withdrawInterest(user.id, id);
  }

  @Post(':id/comments')
  addComment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateProblemCommentDto,
  ) {
    return this.problemsService.addComment(user.id, id, dto);
  }

  @Patch(':id/comments/:commentId')
  updateComment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Body() dto: CreateProblemCommentDto,
  ) {
    return this.problemsService.updateComment(user.id, id, commentId, dto.content);
  }

  @Delete(':id/comments/:commentId')
  removeComment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
  ) {
    return this.problemsService.removeComment(user.id, id, commentId);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.problemsService.remove(user.id, id);
  }
}
