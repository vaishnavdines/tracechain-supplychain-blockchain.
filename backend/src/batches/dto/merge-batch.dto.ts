import { IsArray, IsString, IsNumber, IsDateString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MergeBatchDto {
  @ApiProperty({ example: ['batch-uuid-1', 'batch-uuid-2'] })
  @IsArray()
  @IsString({ each: true })
  inputBatchIds: string[];

  @ApiProperty({ example: 'product-uuid' })
  @IsString()
  outputProductId: string;

  @ApiProperty({ example: 500 })
  @IsNumber()
  outputQuantity: number;

  @ApiProperty({ example: '2026-07-01' })
  @IsDateString()
  productionDate: string;

  @ApiProperty({ example: '2026-08-01', required: false })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;
}
