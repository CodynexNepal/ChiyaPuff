import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateProposalDto {
  @IsUUID()
  recipientId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  topic!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  message!: string;

  @IsDateString()
  proposedDateTime!: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(240)
  durationMinutes?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  suggestedLocation!: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  locationLat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  locationLng?: number;

  @IsOptional()
  @IsUrl()
  @MaxLength(500)
  locationMapUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  senderContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  agenda?: string;

  @IsOptional()
  @IsUUID()
  problemId?: string;
}

export class CounterProposalDto {
  @IsOptional()
  @IsDateString()
  proposedDateTime?: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(240)
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  suggestedLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  agenda?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;
}

export class ProposalActionNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListProposalsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  role?: 'sent' | 'received' | 'all';

  @IsOptional()
  @IsString()
  status?: string;
}
