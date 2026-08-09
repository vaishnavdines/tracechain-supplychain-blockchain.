import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Batch, BatchLineage, Product, User, SupplyChainEvent } from '../common/entities';
import { BatchStatus, EventType } from '../common/enums';
import { CreateBatchDto } from './dto/create-batch.dto';
import { SplitBatchDto } from './dto/split-batch.dto';
import { MergeBatchDto } from './dto/merge-batch.dto';

@Injectable()
export class BatchesService {
  constructor(
    @InjectRepository(Batch)
    private readonly batchRepository: Repository<Batch>,
    @InjectRepository(BatchLineage)
    private readonly lineageRepository: Repository<BatchLineage>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(SupplyChainEvent)
    private readonly eventRepository: Repository<SupplyChainEvent>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateBatchDto, user: User) {
    if (!user.organizationId) {
      throw new ForbiddenException('You must belong to an organization');
    }

    const product = await this.productRepository.findOne({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException('Product not found');
    if (product.organizationId !== user.organizationId) {
      throw new ForbiddenException('Product does not belong to your organization');
    }

    const batchCode = `BATCH-${Date.now()}-${uuidv4().slice(0, 6).toUpperCase()}`;

    const batch = this.batchRepository.create({
      batchCode,
      productId: dto.productId,
      quantity: dto.quantity,
      productionDate: dto.productionDate,
      expiryDate: dto.expiryDate,
      originLocation: dto.originLocation,
      status: BatchStatus.ACTIVE,
      originOrgId: user.organizationId,
      custodianId: user.organizationId,
    });
    const saved = await this.batchRepository.save(batch);

    // Record CREATED event
    const event = this.eventRepository.create({
      batchId: saved.id,
      type: EventType.CREATED,
      location: dto.originLocation,
      organizationId: user.organizationId,
      recordedById: user.id,
    });
    await this.eventRepository.save(event);

    return saved;
  }

  async findAll(user: User) {
    if (!user.organizationId) return [];
    return this.batchRepository.find({
      where: { custodianId: user.organizationId },
      relations: { product: true, originOrganization: true, custodianOrganization: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string) {
    const batch = await this.batchRepository.findOne({
      where: { id },
      relations: { product: true, originOrganization: true, custodianOrganization: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    return batch;
  }

  async split(batchId: string, dto: SplitBatchDto, user: User) {
    const parent = await this.findOne(batchId);
    if (parent.custodianId !== user.organizationId) {
      throw new ForbiddenException('You are not the custodian of this batch');
    }
    if (parent.status !== BatchStatus.ACTIVE) {
      throw new BadRequestException(`Batch is ${parent.status}, cannot split`);
    }

    const totalChildQty = dto.children.reduce((sum, c) => sum + c.quantity, 0);
    if (totalChildQty > Number(parent.quantity)) {
      throw new BadRequestException('Sum of child quantities exceeds parent quantity');
    }

    // Use a database transaction for atomicity
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Update parent status
      await queryRunner.manager.update(Batch, batchId, { status: BatchStatus.SPLIT });

      const childBatches: Batch[] = [];
      for (const child of dto.children) {
        const childBatch = queryRunner.manager.create(Batch, {
          batchCode: `${parent.batchCode}-S${uuidv4().slice(0, 4).toUpperCase()}`,
          productId: parent.productId,
          quantity: child.quantity,
          productionDate: parent.productionDate,
          expiryDate: parent.expiryDate,
          originLocation: parent.originLocation,
          status: BatchStatus.ACTIVE,
          originOrgId: parent.originOrgId,
          custodianId: user.organizationId,
        });
        const saved = await queryRunner.manager.save(childBatch);
        childBatches.push(saved);

        // Create lineage edge
        const edge = queryRunner.manager.create(BatchLineage, {
          parentBatchId: batchId,
          childBatchId: saved.id,
          type: 'SPLIT',
        });
        await queryRunner.manager.save(edge);
      }

      await queryRunner.commitTransaction();

      return {
        parentBatchId: batchId,
        parentStatus: BatchStatus.SPLIT,
        childBatches: childBatches.map(b => ({ id: b.id, batchCode: b.batchCode, quantity: b.quantity })),
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async merge(dto: MergeBatchDto, user: User) {
    if (!user.organizationId) {
      throw new ForbiddenException('You must belong to an organization');
    }

    // Validate all input batches
    const inputBatches: Batch[] = [];
    for (const id of dto.inputBatchIds) {
      const batch = await this.findOne(id);
      if (batch.custodianId !== user.organizationId) {
        throw new ForbiddenException(`You are not the custodian of batch ${batch.batchCode}`);
      }
      if (batch.status !== BatchStatus.ACTIVE) {
        throw new BadRequestException(`Batch ${batch.batchCode} is ${batch.status}, cannot merge`);
      }
      inputBatches.push(batch);
    }

    const product = await this.productRepository.findOne({ where: { id: dto.outputProductId } });
    if (!product) throw new NotFoundException('Output product not found');

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Mark all input batches as CONSUMED
      for (const batch of inputBatches) {
        await queryRunner.manager.update(Batch, batch.id, { status: BatchStatus.CONSUMED });
      }

      // Create output batch
      const outputBatch = queryRunner.manager.create(Batch, {
        batchCode: `BATCH-${Date.now()}-M${uuidv4().slice(0, 4).toUpperCase()}`,
        productId: dto.outputProductId,
        quantity: dto.outputQuantity,
        productionDate: dto.productionDate,
        expiryDate: dto.expiryDate,
        originLocation: inputBatches[0].originLocation,
        status: BatchStatus.ACTIVE,
        originOrgId: user.organizationId,
        custodianId: user.organizationId,
      });
      const saved = await queryRunner.manager.save(outputBatch);

      // Create lineage edges
      for (const input of inputBatches) {
        const edge = queryRunner.manager.create(BatchLineage, {
          parentBatchId: input.id,
          childBatchId: saved.id,
          type: 'MERGE',
        });
        await queryRunner.manager.save(edge);
      }

      await queryRunner.commitTransaction();

      return {
        outputBatch: { id: saved.id, batchCode: saved.batchCode, quantity: saved.quantity },
        consumedBatches: inputBatches.map(b => ({ id: b.id, batchCode: b.batchCode })),
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Get the complete lineage (all descendants) of a batch using recursive CTE.
   * THIS IS THE CORE DIFFERENTIATOR.
   */
  async getLineage(batchId: string): Promise<{ ancestors: any[]; descendants: any[] }> {
    // Find all DESCENDANTS (downstream)
    const descendants = await this.dataSource.query(`
      WITH RECURSIVE descendants AS (
        SELECT bl.child_batch_id, bl.parent_batch_id, bl.type, 1 as depth
        FROM batch_lineage bl
        WHERE bl.parent_batch_id = $1
      UNION ALL
        SELECT bl.child_batch_id, bl.parent_batch_id, bl.type, d.depth + 1
        FROM batch_lineage bl
        JOIN descendants d ON bl.parent_batch_id = d.child_batch_id
      )
      SELECT d.*, b.batch_code, b.quantity, b.status, b.custodian_org_id,
             o.name as custodian_name
      FROM descendants d
      JOIN batches b ON b.id = d.child_batch_id
      JOIN organizations o ON o.id = b.custodian_org_id
      ORDER BY d.depth
    `, [batchId]);

    // Find all ANCESTORS (upstream)
    const ancestors = await this.dataSource.query(`
      WITH RECURSIVE ancestors AS (
        SELECT bl.parent_batch_id, bl.child_batch_id, bl.type, 1 as depth
        FROM batch_lineage bl
        WHERE bl.child_batch_id = $1
      UNION ALL
        SELECT bl.parent_batch_id, bl.child_batch_id, bl.type, a.depth + 1
        FROM batch_lineage bl
        JOIN ancestors a ON bl.child_batch_id = a.parent_batch_id
      )
      SELECT a.*, b.batch_code, b.quantity, b.status, b.origin_org_id,
             o.name as origin_name
      FROM ancestors a
      JOIN batches b ON b.id = a.parent_batch_id
      JOIN organizations o ON o.id = b.origin_org_id
      ORDER BY a.depth DESC
    `, [batchId]);

    return { ancestors, descendants };
  }
}
