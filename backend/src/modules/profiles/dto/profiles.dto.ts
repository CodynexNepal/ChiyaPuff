import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpsertProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitudeApprox?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitudeApprox?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  profession?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(70)
  experienceYears?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skillsOffered?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skillsWanted?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(240)
  currentGoal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  availability?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  interests?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  discussionTopics?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  collaborationGoals?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  startupInterests?: string[];
}
