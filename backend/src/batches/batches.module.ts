import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BatchesService } from './batches.service';
import { BatchesController } from './batches.controller';
import { Batch, BatchLineage, Product, SupplyChainEvent } from '../common/entities';

@Module({
  imports: [TypeOrmModule.forFeature([Batch, BatchLineage, Product, SupplyChainEvent])],
  controllers: [BatchesController],
  providers: [BatchesService],
  exports: [BatchesService],
})
export class BatchesModule {}
