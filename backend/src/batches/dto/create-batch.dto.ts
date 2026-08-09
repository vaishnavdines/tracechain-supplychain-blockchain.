import { IsString, IsNumber, IsDateString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBatchDto {
  @ApiProperty({ example: 'product-uuid-here' })
  @IsString()
  productId: string;

  @ApiProperty({ example: 5000 })
  @IsNumber()
  quantity: number;

  @ApiProperty({ example: '2026-06-15' })
  @IsDateString()
  productionDate: string;

  @ApiProperty({ example: '2026-07-15', required: false })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiProperty({ example: 'Ratnagiri, Maharashtra', required: false })
  @IsOptional()
  @IsString()
  originLocation?: string;
}
