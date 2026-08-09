import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';
import { Batch, BatchLineage, Product, SupplyChainEvent, Organization } from '../common/entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([Batch, BatchLineage, Product, SupplyChainEvent, Organization]),
  ],
  controllers: [PublicController],
  providers: [PublicService],
  exports: [PublicService],
})
export class PublicModule {}
