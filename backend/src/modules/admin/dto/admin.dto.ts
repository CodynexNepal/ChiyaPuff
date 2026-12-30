import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  AccountStatus,
  ModerationActionType,
  ProblemStatus,
  ReportStatus,
  StoryVisibility,
  UserRole,
} from '@prisma/client';

export class UpdateUserStatusDto {
  @IsEnum(AccountStatus)
  status!: AccountStatus;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class UpdateUserRoleDto {
  @IsEnum(UserRole)
  role!: UserRole;
}

export class VerifyUserDto {
  @IsBoolean()
  isVerifiedProfile!: boolean;
}

export class ModerateStoryDto {
  @IsEnum(StoryVisibility)
  visibility!: StoryVisibility;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class ModerateProblemDto {
  @IsEnum(ProblemStatus)
  status!: ProblemStatus;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class ResolveReportDto {
  @IsEnum(ReportStatus)
  status!: ReportStatus;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  resolution!: string;

  @IsOptional()
  @IsEnum(ModerationActionType)
  actionType?: ModerationActionType;
}

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class BroadcastNotificationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  body!: string;
}
