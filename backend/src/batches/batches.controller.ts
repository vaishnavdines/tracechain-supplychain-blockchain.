import { Controller, Post, Get, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BatchesService } from './batches.service';
import { CreateBatchDto } from './dto/create-batch.dto';
import { SplitBatchDto } from './dto/split-batch.dto';
import { MergeBatchDto } from './dto/merge-batch.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Batches')
@Controller('api/batches')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new batch' })
  create(@Body() dto: CreateBatchDto, @Request() req: any) {
    return this.batchesService.create(dto, req.user);
  }

  @Get()
  @ApiOperation({ summary: 'List batches for current organization' })
  findAll(@Request() req: any) {
    return this.batchesService.findAll(req.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get batch by ID' })
  findOne(@Param('id') id: string) {
    return this.batchesService.findOne(id);
  }

  @Get(':id/lineage')
  @ApiOperation({ summary: 'Get batch lineage (ancestors + descendants)' })
  getLineage(@Param('id') id: string) {
    return this.batchesService.getLineage(id);
  }

  @Post(':id/split')
  @ApiOperation({ summary: 'Split a batch into smaller batches' })
  split(@Param('id') id: string, @Body() dto: SplitBatchDto, @Request() req: any) {
    return this.batchesService.split(id, dto, req.user);
  }

  @Post('merge')
  @ApiOperation({ summary: 'Merge multiple batches into one' })
  merge(@Body() dto: MergeBatchDto, @Request() req: any) {
    return this.batchesService.merge(dto, req.user);
  }
}
