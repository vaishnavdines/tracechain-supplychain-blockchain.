import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateProductDto {
  @ApiProperty({ example: 'Organic Alphonso Mangoes' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'Premium grade Alphonso mangoes from Ratnagiri', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'FRUIT' })
  @IsString()
  category: string;

  @ApiProperty({ example: 'KG', required: false })
  @IsOptional()
  @IsString()
  unitOfMeasure?: string;
}
