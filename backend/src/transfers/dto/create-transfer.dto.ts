import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTransferDto {
  @ApiProperty({ example: 'batch-uuid-here' })
  @IsString()
  batchId: string;

  @ApiProperty({ example: 'receiver-org-uuid' })
  @IsString()
  receiverOrgId: string;
}
