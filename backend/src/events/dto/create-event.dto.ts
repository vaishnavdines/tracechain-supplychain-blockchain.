import { IsString, IsEnum, IsOptional, IsObject } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { EventType } from '../../common/enums';

export class CreateEventDto {
  @ApiProperty({ enum: EventType, example: EventType.QUALITY_CHECK })
  @IsEnum(EventType)
  type: EventType;

  @ApiProperty({ example: 'Mumbai Cold Storage', required: false })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiProperty({ example: { temperature: 4.2, humidity: 85 }, required: false })
  @IsOptional()
  @IsObject()
  data?: Record<string, any>;

  @ApiProperty({ example: 'Passed visual inspection', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
