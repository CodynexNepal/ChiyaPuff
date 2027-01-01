import { EngagementEventType, TargetType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class BatchImpressionItemDto {
  @IsEnum(TargetType)
  targetType!: TargetType;

  @IsUUID()
  targetId!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600000)
  dwellMs?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  viewportPct?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  eventKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;
}

export class RecordImpressionsBatchDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BatchImpressionItemDto)
  items!: BatchImpressionItemDto[];
}

export class RecordEngagementEventDto {
  @IsEnum(TargetType)
  targetType!: TargetType;

  @IsUUID()
  targetId!: string;

  @IsEnum(EngagementEventType)
  eventType!: EngagementEventType;
}

export class AnalyticsRangeQueryDto {
  @IsOptional()
  @IsIn(['7d', '28d', '90d', 'custom'])
  range?: '7d' | '28d' | '90d' | 'custom' = '28d';

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
