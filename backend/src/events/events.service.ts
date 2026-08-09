import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { SupplyChainEvent, Batch, User } from '../common/entities';
import { BatchStatus } from '../common/enums';
import { CreateEventDto } from './dto/create-event.dto';

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(SupplyChainEvent)
    private readonly eventRepository: Repository<SupplyChainEvent>,
    @InjectRepository(Batch)
    private readonly batchRepository: Repository<Batch>,
  ) {}

  async create(batchId: string, dto: CreateEventDto, user: User) {
    const batch = await this.batchRepository.findOne({ where: { id: batchId } });
    if (!batch) throw new NotFoundException('Batch not found');
    if (batch.custodianId !== user.organizationId) {
      throw new ForbiddenException('You are not the custodian of this batch');
    }
    if (batch.status !== BatchStatus.ACTIVE) {
      throw new BadRequestException(`Batch is ${batch.status}, cannot record events`);
    }

    // Compute event hash for blockchain anchoring
    const hashInput = JSON.stringify({
      batchId, type: dto.type, timestamp: new Date().toISOString(), data: dto.data,
    });
    const eventHash = createHash('sha256').update(hashInput).digest('hex');

    const event = this.eventRepository.create({
      batchId,
      type: dto.type,
      location: dto.location,
      data: dto.data,
      notes: dto.notes,
      eventHash,
      organizationId: user.organizationId,
      recordedById: user.id,
    });

    return this.eventRepository.save(event);
  }

  async findByBatch(batchId: string) {
    return this.eventRepository.find({
      where: { batchId },
      relations: { organization: true, recordedBy: true },
      order: { createdAt: 'ASC' },
    });
  }
}
