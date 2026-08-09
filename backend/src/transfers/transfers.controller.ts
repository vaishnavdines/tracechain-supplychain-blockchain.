import { Controller, Post, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TransfersService } from './transfers.service';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Transfers')
@Controller('api/transfers')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class TransfersController {
  constructor(private readonly transfersService: TransfersService) {}

  @Post()
  @ApiOperation({ summary: 'Initiate a batch transfer' })
  create(@Body() dto: CreateTransferDto, @Request() req: any) {
    return this.transfersService.create(dto, req.user);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Accept a batch transfer' })
  accept(@Param('id') id: string, @Request() req: any) {
    return this.transfersService.accept(id, req.user);
  }
}
