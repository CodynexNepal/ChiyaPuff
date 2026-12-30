import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ConsentStatus, StoryVisibility } from '@prisma/client';

export class CreateStoryDto {
  @IsOptional()
  @IsUUID()
  meetupId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  summary!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  content!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  discussionTopics?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keyTakeaways?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  conclusions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  lessons?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  collaborationOutcome?: string;

  @IsOptional()
  @IsEnum(StoryVisibility)
  visibility?: StoryVisibility;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  participantIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imageUrls?: string[];
}

export class UpdateStoryDto extends CreateStoryDto {}

export class StoryConsentDto {
  @IsEnum(ConsentStatus)
  consentStatus!: ConsentStatus;
}
