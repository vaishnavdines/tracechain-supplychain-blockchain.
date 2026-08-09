import { IsString, IsEnum, IsOptional, IsEmail } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { OrganizationType } from '../../common/enums';

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Ratnagiri Mango Farms' })
  @IsString()
  name: string;

  @ApiProperty({ enum: OrganizationType, example: OrganizationType.SUPPLIER })
  @IsEnum(OrganizationType)
  type: OrganizationType;

  @ApiProperty({ example: 'Ratnagiri, Maharashtra', required: false })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiProperty({ example: 'contact@mangoFarms.com', required: false })
  @IsOptional()
  @IsEmail()
  contactEmail?: string;
}
