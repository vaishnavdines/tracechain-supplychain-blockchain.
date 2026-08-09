import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Transfer, Batch, Organization, User, SupplyChainEvent } from '../common/entities';
import { TransferStatus, BatchStatus, EventType } from '../common/enums';
import { CreateTransferDto } from './dto/create-transfer.dto';

@Injectable()
export class TransfersService {
  constructor(
    @InjectRepository(Transfer)
    private readonly transferRepository: Repository<Transfer>,
    @InjectRepository(Batch)
    private readonly batchRepository: Repository<Batch>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateTransferDto, user: User) {
    const batch = await this.batchRepository.findOne({ where: { id: dto.batchId } });
    if (!batch) throw new NotFoundException('Batch not found');
    if (batch.custodianId !== user.organizationId) {
      throw new ForbiddenException('You are not the custodian of this batch');
    }
    if (batch.status !== BatchStatus.ACTIVE) {
      throw new BadRequestException(`Batch is ${batch.status}, cannot transfer`);
    }

    const receiverOrg = await this.orgRepository.findOne({ where: { id: dto.receiverOrgId } });
    if (!receiverOrg) throw new NotFoundException('Receiver organization not found');
    if (dto.receiverOrgId === user.organizationId) {
      throw new BadRequestException('Cannot transfer to your own organization');
    }

    // Check for existing pending transfer
    const existingPending = await this.transferRepository.findOne({
      where: { batchId: dto.batchId, status: TransferStatus.PENDING },
    });
    if (existingPending) {
      throw new BadRequestException('This batch already has a pending transfer');
    }

    const transfer = this.transferRepository.create({
      batchId: dto.batchId,
      senderOrgId: user.organizationId,
      receiverOrgId: dto.receiverOrgId,
      status: TransferStatus.PENDING,
      initiatedById: user.id,
    });

    return this.transferRepository.save(transfer);
  }

  async accept(id: string, user: User) {
    const transfer = await this.transferRepository.findOne({ where: { id }, relations: { batch: true } });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.status !== TransferStatus.PENDING) {
      throw new BadRequestException(`Transfer is already ${transfer.status}`);
    }
    if (transfer.receiverOrgId !== user.organizationId) {
      throw new ForbiddenException('Only the receiving organization can accept this transfer');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      transfer.status = TransferStatus.ACCEPTED;
      await queryRunner.manager.save(transfer);

      transfer.batch.custodianId = user.organizationId;
      await queryRunner.manager.save(transfer.batch);
      
      const event = queryRunner.manager.create(SupplyChainEvent, {
        batchId: transfer.batchId,
        type: EventType.RECEIVED,
        organizationId: user.organizationId,
        recordedById: user.id,
      });
      await queryRunner.manager.save(event);

      await queryRunner.commitTransaction();
      return transfer;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
