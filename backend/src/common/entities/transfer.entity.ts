import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { TransferStatus } from '../enums';
import { Batch } from './batch.entity';
import { Organization } from './organization.entity';
import { User } from './user.entity';

@Entity('transfers')
export class Transfer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Batch)
  @JoinColumn({ name: 'batch_id' })
  batch: Batch;

  @Column({ name: 'batch_id' })
  batchId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'sender_org_id' })
  senderOrganization: Organization;

  @Column({ name: 'sender_org_id' })
  senderOrgId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'receiver_org_id' })
  receiverOrganization: Organization;

  @Column({ name: 'receiver_org_id' })
  receiverOrgId: string;

  @Column({ type: 'enum', enum: TransferStatus, default: TransferStatus.PENDING })
  status: TransferStatus;

  @Column({ name: 'blockchain_tx_hash', nullable: true })
  blockchainTxHash: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'initiated_by' })
  initiatedBy: User;

  @Column({ name: 'initiated_by' })
  initiatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
