import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum MessageTypeDto {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  AUDIO = 'AUDIO',
  VOICE = 'VOICE',
  DOCUMENT = 'DOCUMENT',
  LOCATION = 'LOCATION',
  CONTACT = 'CONTACT',
  SYSTEM = 'SYSTEM',
}

export class CreateDirectConversationDto {
  @ApiProperty()
  @IsUUID()
  recipientId!: string;
}

export class AttachmentInputDto {
  @ApiProperty({ enum: ['IMAGE', 'VIDEO', 'AUDIO', 'VOICE', 'DOCUMENT'] })
  @IsEnum(['IMAGE', 'VIDEO', 'AUDIO', 'VOICE', 'DOCUMENT'])
  kind!: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'VOICE' | 'DOCUMENT';

  @ApiProperty()
  @IsString()
  @MaxLength(128)
  mimeType!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(255)
  fileName!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @ApiProperty()
  @IsString()
  @MaxLength(255)
  storageKey!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(1024)
  url!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;
}

export class SendMessageDto {
  @ApiProperty()
  @IsUUID()
  clientMessageId!: string;

  @ApiPropertyOptional({ enum: MessageTypeDto, default: MessageTypeDto.TEXT })
  @IsOptional()
  @IsEnum(MessageTypeDto)
  type?: MessageTypeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  replyToId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  forwardedFromId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  mentions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional({ type: [AttachmentInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentInputDto)
  attachments?: AttachmentInputDto[];
}

export class EditMessageDto {
  @ApiProperty()
  @IsString()
  @MaxLength(8000)
  body!: string;
}

export class ReactMessageDto {
  @ApiProperty({ example: '👍' })
  @IsString()
  @MaxLength(16)
  emoji!: string;
}

export class ArchiveConversationDto {
  @ApiProperty()
  @IsBoolean()
  archived!: boolean;
}

export class MuteConversationDto {
  @ApiPropertyOptional({ description: 'ISO timestamp or null to unmute' })
  @IsOptional()
  @IsISO8601()
  mutedUntil?: string | null;
}

export class ReceiptCursorDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(1000000000)
  upToSeq!: number;
}
