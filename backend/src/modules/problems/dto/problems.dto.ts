import { IsArray, IsBoolean, IsEnum, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { OpportunityCategory, ProblemStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateProblemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description!: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  expectedOutcome!: string;

  @IsOptional()
  @IsEnum(OpportunityCategory)
  opportunityCategory?: OpportunityCategory;

  @IsOptional()
  @IsObject()
  opportunityMeta?: Record<string, unknown>;
}

export class UpdateProblemDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  expectedOutcome?: string;

  @IsOptional()
  @IsEnum(ProblemStatus)
  status?: ProblemStatus;

  @IsOptional()
  @IsEnum(OpportunityCategory)
  opportunityCategory?: OpportunityCategory;

  @IsOptional()
  @IsObject()
  opportunityMeta?: Record<string, unknown>;
}

export class ProblemInterestDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CreateProblemCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content!: string;

  @IsOptional()
  @IsBoolean()
  isSolution?: boolean;
}

export class ListProblemsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsEnum(OpportunityCategory)
  opportunityCategory?: OpportunityCategory;

  @IsOptional()
  @IsString()
  q?: string;
}
