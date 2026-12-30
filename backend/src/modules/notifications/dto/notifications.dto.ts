import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class RegisterPushTokenDto {
  @IsString()
  @IsNotEmpty()
  pushToken!: string;
}

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  pushEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  proposalAlerts?: boolean;

  @IsOptional()
  @IsBoolean()
  meetupReminders?: boolean;

  @IsOptional()
  @IsBoolean()
  communityActivity?: boolean;
}
