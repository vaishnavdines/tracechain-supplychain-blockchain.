import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Organization, User } from '../common/entities';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UserRole } from '../common/enums';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(dto: CreateOrganizationDto, userId: string) {
    const existing = await this.orgRepository.findOne({ where: { name: dto.name } });
    if (existing) {
      throw new ConflictException('Organization name already exists');
    }

    const org = this.orgRepository.create(dto);
    const saved = await this.orgRepository.save(org);

    // Assign the creating user to this org as ORG_ADMIN
    await this.userRepository.update(userId, {
      organizationId: saved.id,
      role: UserRole.ORG_ADMIN,
    });

    return saved;
  }

  async findAll() {
    return this.orgRepository.find({ relations: { members: true } });
  }

  async findOne(id: string) {
    const org = await this.orgRepository.findOne({ where: { id }, relations: { members: true } });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async addMember(orgId: string, userId: string, role: UserRole, requestingUser: User) {
    if (requestingUser.organizationId !== orgId && requestingUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('You can only add members to your own organization');
    }
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.organizationId) throw new ConflictException('User already belongs to an organization');

    await this.userRepository.update(userId, { organizationId: orgId, role });
    return { message: 'Member added successfully' };
  }
}
