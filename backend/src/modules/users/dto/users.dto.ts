import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { ProfileVisibility } from '@prisma/client';

export class UpdatePrivacyDto {
  @IsOptional()
  @IsEnum(ProfileVisibility)
  privacyVisibility?: ProfileVisibility;

  @IsOptional()
  @IsBoolean()
  showLocationInDiscover?: boolean;
}
