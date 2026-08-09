import { Controller, Post, Get, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Supply Chain Events')
@Controller('api/batches/:batchId/events')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @ApiOperation({ summary: 'Record a supply chain event for a batch' })
  create(
    @Param('batchId') batchId: string,
    @Body() dto: CreateEventDto,
    @Request() req: any,
  ) {
    return this.eventsService.create(batchId, dto, req.user);
  }

  @Get()
  @ApiOperation({ summary: 'Get all events for a batch' })
  findByBatch(@Param('batchId') batchId: string) {
    return this.eventsService.findByBatch(batchId);
  }
}
