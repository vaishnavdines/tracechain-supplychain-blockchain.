import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { RecallSeverity } from '../enums';
import { Batch } from './batch.entity';
import { User } from './user.entity';

@Entity('recalls')
export class Recall {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Batch)
  @JoinColumn({ name: 'batch_id' })
  batch: Batch;

  @Column({ name: 'batch_id' })
  batchId: string;

  @Column()
  reason: string;

  @Column({ type: 'enum', enum: RecallSeverity })
  severity: RecallSeverity;

  @Column({ name: 'affected_batch_count', default: 0 })
  affectedBatchCount: number;

  @Column({ name: 'affected_org_count', default: 0 })
  affectedOrgCount: number;

  @Column({ name: 'total_affected_quantity', type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalAffectedQuantity: number;

  @Column({ name: 'blockchain_tx_hash', nullable: true })
  blockchainTxHash: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'initiated_by' })
  initiatedBy: User;

  @Column({ name: 'initiated_by' })
  initiatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
