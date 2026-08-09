import { Controller, Post, Get, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard, Roles } from '../auth/guards/roles.guard';
import { UserRole } from '../common/enums';

@ApiTags('Organizations')
@Controller('api/organizations')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OrganizationsController {
  constructor(private readonly orgService: OrganizationsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new organization' })
  create(@Body() dto: CreateOrganizationDto, @Request() req: any) {
    return this.orgService.create(dto, req.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List all organizations' })
  findAll() {
    return this.orgService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get organization by ID' })
  findOne(@Param('id') id: string) {
    return this.orgService.findOne(id);
  }

  @Post(':orgId/members')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Add a member to an organization' })
  addMember(
    @Param('orgId') orgId: string,
    @Body() body: { userId: string; role: UserRole },
    @Request() req: any,
  ) {
    return this.orgService.addMember(orgId, body.userId, body.role, req.user);
  }
}
