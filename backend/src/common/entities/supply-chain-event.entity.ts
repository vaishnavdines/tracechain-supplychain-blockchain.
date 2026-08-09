import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { EventType } from '../enums';
import { Batch } from './batch.entity';
import { Organization } from './organization.entity';
import { User } from './user.entity';

@Entity('supply_chain_events')
@Index(['batchId'])
export class SupplyChainEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Batch)
  @JoinColumn({ name: 'batch_id' })
  batch: Batch;

  @Column({ name: 'batch_id' })
  batchId: string;

  @Column({ type: 'enum', enum: EventType })
  type: EventType;

  @Column({ nullable: true })
  location: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ nullable: true })
  notes: string;

  @Column({ name: 'event_hash', nullable: true })
  eventHash: string;

  @Column({ name: 'blockchain_tx_hash', nullable: true })
  blockchainTxHash: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'recorded_by' })
  recordedBy: User;

  @Column({ name: 'recorded_by' })
  recordedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
