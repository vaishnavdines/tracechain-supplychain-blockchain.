import { IsArray, ValidateNested, IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

class SplitChild {
  @ApiProperty({ example: 100 })
  @IsNumber()
  quantity: number;

  @ApiProperty({ example: 'Bag-001', required: false })
  @IsOptional()
  @IsString()
  label?: string;
}

export class SplitBatchDto {
  @ApiProperty({ type: [SplitChild] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SplitChild)
  children: SplitChild[];
}
