import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Recall, Batch, User } from '../common/entities';
import { BatchStatus, UserRole } from '../common/enums';
import { CreateRecallDto } from './dto/create-recall.dto';

@Injectable()
export class RecallsService {
  constructor(
    @InjectRepository(Recall)
    private readonly recallRepository: Repository<Recall>,
    @InjectRepository(Batch)
    private readonly batchRepository: Repository<Batch>,
    private readonly dataSource: DataSource,
  ) {}

  async initiateRecall(dto: CreateRecallDto, user: User) {
    const batch = await this.batchRepository.findOne({
      where: { id: dto.batchId },
      relations: { originOrganization: true, custodianOrganization: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    if (batch.originOrgId !== user.organizationId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only the origin organization or admin can initiate recalls');
    }

    if (batch.status === BatchStatus.RECALLED || batch.status === BatchStatus.AFFECTED) {
      throw new BadRequestException('Batch is already recalled or affected by a recall');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(Batch, dto.batchId, { status: BatchStatus.RECALLED });

      const affectedBatches: Array<{ id: string; batch_code: string; quantity: number; custodian_org_id: string; custodian_name: string }> = await queryRunner.query(`
        WITH RECURSIVE affected AS (
          SELECT bl.child_batch_id
          FROM batch_lineage bl
          WHERE bl.parent_batch_id = $1
        UNION ALL
          SELECT bl.child_batch_id
          FROM batch_lineage bl
          JOIN affected a ON bl.parent_batch_id = a.child_batch_id
        )
        SELECT DISTINCT b.id, b.batch_code, b.quantity, b.custodian_org_id,
               o.name as custodian_name
        FROM affected a
        JOIN batches b ON b.id = a.child_batch_id
        JOIN organizations o ON o.id = b.custodian_org_id
        WHERE b.status = 'ACTIVE'
      `, [dto.batchId]);

      for (const affected of affectedBatches) {
        await queryRunner.manager.update(Batch, affected.id, { status: BatchStatus.AFFECTED });
      }

      const affectedOrgIds = [...new Set(affectedBatches.map(b => b.custodian_org_id))];
      const totalAffectedQuantity = affectedBatches.reduce(
        (sum, b) => sum + Number(b.quantity), 0
      );

      const recall = queryRunner.manager.create(Recall, {
        batchId: dto.batchId,
        reason: dto.reason,
        severity: dto.severity,
        affectedBatchCount: affectedBatches.length,
        affectedOrgCount: affectedOrgIds.length,
        totalAffectedQuantity,
        initiatedById: user.id,
      });
      const savedRecall = await queryRunner.manager.save(recall);

      await queryRunner.commitTransaction();

      return {
        recall: savedRecall,
        sourceBatch: {
          id: batch.id,
          batchCode: batch.batchCode,
          status: 'RECALLED',
        },
        impact: {
          affectedBatchCount: affectedBatches.length,
          affectedOrganizationCount: affectedOrgIds.length,
          totalAffectedQuantity,
          affectedBatches: affectedBatches.map(b => ({
            id: b.id,
            batchCode: b.batch_code,
            quantity: Number(b.quantity),
            custodian: b.custodian_name,
          })),
          affectedOrganizations: affectedOrgIds,
        },
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findAll() {
    return this.recallRepository.find({
      relations: { batch: true, initiatedBy: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string) {
    const recall = await this.recallRepository.findOne({
      where: { id },
      relations: { batch: true, initiatedBy: true },
    });
    if (!recall) throw new NotFoundException('Recall not found');
    return recall;
  }
}
