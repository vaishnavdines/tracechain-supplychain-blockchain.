import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product, User } from '../common/entities';
import { CreateProductDto } from './dto/create-product.dto';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) {}

  async create(dto: CreateProductDto, user: User) {
    if (!user.organizationId) {
      throw new ForbiddenException('You must belong to an organization to create products');
    }
    const product = this.productRepository.create({
      ...dto,
      organizationId: user.organizationId,
    });
    return this.productRepository.save(product);
  }

  async findAll(orgId?: string) {
    const where = orgId ? { organizationId: orgId } : {};
    return this.productRepository.find({ where, relations: { organization: true } });
  }

  async findOne(id: string) {
    const product = await this.productRepository.findOne({ where: { id }, relations: { organization: true } });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }
}
