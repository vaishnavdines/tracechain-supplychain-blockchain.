import { Controller, Post, Get, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RecallsService } from './recalls.service';
import { CreateRecallDto } from './dto/create-recall.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Recalls')
@Controller('api/recalls')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class RecallsController {
  constructor(private readonly recallsService: RecallsService) {}

  @Post()
  @ApiOperation({ summary: 'Initiate a recall — propagates through lineage graph' })
  create(@Body() dto: CreateRecallDto, @Request() req: any) {
    return this.recallsService.initiateRecall(dto, req.user);
  }

  @Get()
  @ApiOperation({ summary: 'List all recalls' })
  findAll() {
    return this.recallsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get recall details with impact report' })
  findOne(@Param('id') id: string) {
    return this.recallsService.findOne(id);
  }
}
