import { IsString, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { RecallSeverity } from '../../common/enums';

export class CreateRecallDto {
  @ApiProperty({ example: 'batch-uuid-here' })
  @IsString()
  batchId: string;

  @ApiProperty({ example: 'E. coli contamination detected in batch' })
  @IsString()
  reason: string;

  @ApiProperty({ enum: RecallSeverity, example: RecallSeverity.CRITICAL })
  @IsEnum(RecallSeverity)
  severity: RecallSeverity;
}
