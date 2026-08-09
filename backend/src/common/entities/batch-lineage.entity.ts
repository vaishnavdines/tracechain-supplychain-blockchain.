import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Batch } from './batch.entity';

@Entity('batch_lineage')
@Index(['parentBatchId'])
@Index(['childBatchId'])
export class BatchLineage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Batch)
  @JoinColumn({ name: 'parent_batch_id' })
  parentBatch: Batch;

  @Column({ name: 'parent_batch_id' })
  parentBatchId: string;

  @ManyToOne(() => Batch)
  @JoinColumn({ name: 'child_batch_id' })
  childBatch: Batch;

  @Column({ name: 'child_batch_id' })
  childBatchId: string;

  @Column({ type: 'varchar', length: 10 })
  type: 'SPLIT' | 'MERGE';

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
