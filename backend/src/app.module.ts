import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ProductsModule } from './products/products.module';
import { BatchesModule } from './batches/batches.module';
import { EventsModule } from './events/events.module';
import { TransfersModule } from './transfers/transfers.module';
import { RecallsModule } from './recalls/recalls.module';
import { BlockchainModule } from './blockchain/blockchain.module';
import { PublicModule } from './public/public.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST', 'localhost'),
        port: configService.get<number>('DB_PORT', 5432),
        username: configService.get<string>('DB_USERNAME', 'postgres'),
        password: configService.get<string>('DB_PASSWORD', 'postgres'),
        database: configService.get<string>('DB_DATABASE', 'tracechain'),
        autoLoadEntities: true,
        synchronize: true, // For development only
      }),
      inject: [ConfigService],
    }),
    AuthModule,
    OrganizationsModule,
    ProductsModule,
    BatchesModule,
    EventsModule,
    TransfersModule,
    RecallsModule,
    BlockchainModule,
    PublicModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
