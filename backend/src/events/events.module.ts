import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventsService } from './events.service';
import { EventsController } from './events.controller';
import { SupplyChainEvent, Batch } from '../common/entities';

@Module({
  imports: [TypeOrmModule.forFeature([SupplyChainEvent, Batch])],
  controllers: [EventsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
