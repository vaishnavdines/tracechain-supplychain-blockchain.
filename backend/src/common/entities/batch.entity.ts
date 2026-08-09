import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BatchStatus } from '../enums';
import { Product } from './product.entity';
import { Organization } from './organization.entity';

@Entity('batches')
@Index(['status'])
@Index(['custodianId'])
export class Batch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'batch_code', unique: true })
  batchCode: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ name: 'product_id' })
  productId: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  quantity: number;

  @Column({ name: 'production_date', type: 'date' })
  productionDate: Date;

  @Column({ name: 'expiry_date', type: 'date', nullable: true })
  expiryDate: Date;

  @Column({ name: 'origin_location', nullable: true })
  originLocation: string;

  @Column({ type: 'enum', enum: BatchStatus, default: BatchStatus.ACTIVE })
  status: BatchStatus;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'origin_org_id' })
  originOrganization: Organization;

  @Column({ name: 'origin_org_id' })
  originOrgId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'custodian_org_id' })
  custodianOrganization: Organization;

  @Column({ name: 'custodian_org_id' })
  custodianId: string;

  @Column({ name: 'blockchain_tx_hash', nullable: true })
  blockchainTxHash: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
