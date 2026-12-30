import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export enum DevicePlatformDto {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
  WEB = 'WEB',
  DESKTOP = 'DESKTOP',
}

export enum PushProviderDto {
  FCM = 'FCM',
  APNS = 'APNS',
  EXPO = 'EXPO',
}

export class RegisterDeviceDto {
  @ApiProperty({ example: 'pixel-8-dinesh-01' })
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  deviceIdentifier!: string;

  @ApiPropertyOptional({ example: 'Pixel 8 Pro' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiProperty({ enum: DevicePlatformDto })
  @IsEnum(DevicePlatformDto)
  platform!: DevicePlatformDto;

  @ApiPropertyOptional({ example: '1.0.0' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  pushToken?: string;

  @ApiPropertyOptional({ enum: PushProviderDto })
  @IsOptional()
  @IsEnum(PushProviderDto)
  pushProvider?: PushProviderDto;
}

export class RevokeOtherSessionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currentDeviceId?: string;
}
