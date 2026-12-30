import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UpdatePrivacyDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch('me/privacy')
  updatePrivacy(@CurrentUser() user: AuthUser, @Body() dto: UpdatePrivacyDto) {
    return this.usersService.updatePrivacy(user.id, dto);
  }

  @Delete('me')
  deleteAccount(@CurrentUser() user: AuthUser) {
    return this.usersService.deleteAccount(user.id);
  }

  @Get('me/blocks')
  listBlocked(@CurrentUser() user: AuthUser) {
    return this.usersService.listBlockedUsers(user.id);
  }

  @Post('me/blocks/:userId')
  blockUser(@CurrentUser() user: AuthUser, @Param('userId') targetUserId: string) {
    return this.usersService.blockUser(user.id, targetUserId);
  }

  @Delete('me/blocks/:userId')
  unblockUser(@CurrentUser() user: AuthUser, @Param('userId') targetUserId: string) {
    return this.usersService.unblockUser(user.id, targetUserId);
  }
}
