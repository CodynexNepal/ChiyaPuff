import { IsBoolean, IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class RescheduleMeetupDto {
  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;
}

export class CancelMeetupDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ConfirmAttendanceDto {
  @IsBoolean()
  attended!: boolean;
}

export class ListMeetupsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  status?: string;
}
