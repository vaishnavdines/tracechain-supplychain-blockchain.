import { Controller, Get, Param, Res, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiProduces } from '@nestjs/swagger';
import { PublicService } from './public.service';

@ApiTags('Public Product Passport')
@Controller('api/public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('passport/:batchCode')
  @ApiOperation({ summary: 'Get full Digital Product Passport (no auth required for consumers)' })
  @ApiResponse({ status: 200, description: 'Complete verified product provenance and history' })
  async getPassport(@Param('batchCode') batchCode: string, @Req() req: any) {
    const origin = `${req.protocol}://${req.get('host')}`;
    return this.publicService.getProductPassport(batchCode, origin);
  }

  @Get('passport/:batchCode/qr')
  @ApiOperation({ summary: 'Download/display raw PNG QR code for batch packaging' })
  @ApiProduces('image/png')
  async getQrImage(
    @Param('batchCode') batchCode: string,
    @Req() req: any,
    @Res() res: any,
  ) {
    const origin = `${req.protocol}://${req.get('host')}`;
    const buffer = await this.publicService.getQrImage(batchCode, origin);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `inline; filename="qr-${batchCode}.png"`);
    res.send(buffer);
  }
}
