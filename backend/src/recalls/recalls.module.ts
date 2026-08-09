import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecallsService } from './recalls.service';
import { RecallsController } from './recalls.controller';
import { Recall, Batch } from '../common/entities';

@Module({
  imports: [TypeOrmModule.forFeature([Recall, Batch])],
  controllers: [RecallsController],
  providers: [RecallsService],
  exports: [RecallsService],
})
export class RecallsModule {}
