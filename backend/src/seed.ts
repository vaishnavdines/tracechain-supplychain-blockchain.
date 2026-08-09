import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { AppModule } from './app.module';
import {
  User,
  Organization,
  Product,
  Batch,
  BatchLineage,
  SupplyChainEvent,
  Transfer,
} from './common/entities';
import {
  UserRole,
  OrganizationType,
  BatchStatus,
  TransferStatus,
  EventType,
} from './common/enums';

async function seed() {
  console.log('🌱 Starting TraceChain Database Seeding...');
  const app = await NestFactory.createApplicationContext(AppModule);
  const dataSource = app.get(DataSource);

  // Clean existing tables (in development order)
  console.log('🧹 Cleaning old data...');
  await dataSource.query('TRUNCATE TABLE recalls, transfers, supply_chain_events, batch_lineage, batches, products, users, organizations CASCADE');

  const orgRepo = dataSource.getRepository(Organization);
  const userRepo = dataSource.getRepository(User);
  const productRepo = dataSource.getRepository(Product);
  const batchRepo = dataSource.getRepository(Batch);
  const lineageRepo = dataSource.getRepository(BatchLineage);
  const eventRepo = dataSource.getRepository(SupplyChainEvent);
  const transferRepo = dataSource.getRepository(Transfer);

  // 1. Create Organizations
  console.log('🏢 Creating supply chain organizations...');
  const farmOrg = await orgRepo.save(
    orgRepo.create({
      name: 'Ratnagiri Organic Orchards',
      type: OrganizationType.SUPPLIER,
      location: 'Ratnagiri, Maharashtra, India (16.9902° N, 73.3120° E)',
      contactEmail: 'contact@ratnagiriorchards.com',
      blockchainAddress: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    }),
  );

  const processorOrg = await orgRepo.save(
    orgRepo.create({
      name: 'Apex Pure Foods & Processing Ltd',
      type: OrganizationType.MANUFACTURER,
      location: 'Pune Industrial Area, Maharashtra, India',
      contactEmail: 'ops@apexfoods.com',
      blockchainAddress: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
    }),
  );

  const logisticsOrg = await orgRepo.save(
    orgRepo.create({
      name: 'ColdLink Express Logistics',
      type: OrganizationType.DISTRIBUTOR,
      location: 'Navi Mumbai Cold Hub, India',
      contactEmail: 'tracking@coldlink.com',
      blockchainAddress: '0x90F79bf6EB2c4f870365E785982E1f101E93b906',
    }),
  );

  const retailOrg = await orgRepo.save(
    orgRepo.create({
      name: 'FreshMart Gourmet Supermarkets',
      type: OrganizationType.RETAILER,
      location: 'Bandra West, Mumbai, India',
      contactEmail: 'inventory@freshmart.com',
      blockchainAddress: '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65',
    }),
  );

  // 2. Create Users
  console.log('👤 Creating users with hashed credentials...');
  const hashedPassword = await bcrypt.hash('Password123!', 10);

  const adminUser = await userRepo.save(
    userRepo.create({
      email: 'admin@tracechain.io',
      password: hashedPassword,
      name: 'TraceChain System Administrator',
      role: UserRole.ADMIN,
    }),
  );

  const farmerUser = await userRepo.save(
    userRepo.create({
      email: 'farmer.raj@orchards.com',
      password: hashedPassword,
      name: 'Raj Patil (Master Grower)',
      role: UserRole.ORG_ADMIN,
      organizationId: farmOrg.id,
    }),
  );

  const processorUser = await userRepo.save(
    userRepo.create({
      email: 'processor.vikram@apexfoods.com',
      password: hashedPassword,
      name: 'Vikram Mehta (Plant Manager)',
      role: UserRole.ORG_ADMIN,
      organizationId: processorOrg.id,
    }),
  );

  const distributorUser = await userRepo.save(
    userRepo.create({
      email: 'logistics.anil@coldlink.com',
      password: hashedPassword,
      name: 'Anil Deshmukh (Fleet Supervisor)',
      role: UserRole.ORG_ADMIN,
      organizationId: logisticsOrg.id,
    }),
  );

  const retailerUser = await userRepo.save(
    userRepo.create({
      email: 'retailer.meera@freshmart.com',
      password: hashedPassword,
      name: 'Meera Rao (Store Manager)',
      role: UserRole.ORG_ADMIN,
      organizationId: retailOrg.id,
    }),
  );

  // 3. Create Products
  console.log('📦 Creating product catalog across tiers...');
  const rawMango = await productRepo.save(
    productRepo.create({
      name: 'GI-Tagged Ratnagiri Alphonso Mango',
      description: 'Grade-A export quality naturally ripened Alphonso mangoes',
      category: 'RAW_AGRICULTURE',
      unitOfMeasure: 'KG',
      organizationId: farmOrg.id,
    }),
  );

  const mangoPulp = await productRepo.save(
    productRepo.create({
      name: 'Aseptic Premium Mango Puree (100% Natural)',
      description: 'Sterilized, pasteurized pure Alphonso pulp without additives',
      category: 'PROCESSED_INGREDIENTS',
      unitOfMeasure: 'LITRE',
      organizationId: processorOrg.id,
    }),
  );

  const mangoJuiceBottle = await productRepo.save(
    productRepo.create({
      name: 'TracePure Alphonso Nectar 1000ml Bottle',
      description: 'Ready-to-drink premium Alphonso nectar with full digital passport',
      category: 'CONSUMER_GOODS',
      unitOfMeasure: 'BOTTLE',
      organizationId: processorOrg.id,
    }),
  );

  // 4. Batch Lifecycle & Lineage Transformation
  console.log('🌿 Creating root farm harvest batch...');
  const rootBatch = await batchRepo.save(
    batchRepo.create({
      batchCode: 'TC-2026-FARM-HARVEST-01',
      productId: rawMango.id,
      quantity: 10000,
      productionDate: new Date('2026-05-10'),
      expiryDate: new Date('2026-06-10'),
      originLocation: 'Orchard Block 4B, Ratnagiri',
      status: BatchStatus.SPLIT,
      originOrgId: farmOrg.id,
      custodianId: farmOrg.id,
      blockchainTxHash: '0x8a91c3d8e5781a9437b4f59cfad321528646b9623e1b7829a674e2d3f789ab01',
    }),
  );

  // Farm Events
  const e1Hash = createHash('sha256').update(JSON.stringify({ batch: rootBatch.id, step: 'HARVEST' })).digest('hex');
  await eventRepo.save(
    eventRepo.create({
      batchId: rootBatch.id,
      type: EventType.HARVESTED,
      location: 'Block 4B, Ratnagiri Orchard',
      data: { ambientTemp: '28C', harvestMethod: 'Manual Hand-Picked', ripenessIndex: '85%' },
      notes: 'Hand-picked during early morning optimal harvest window.',
      eventHash: e1Hash,
      organizationId: farmOrg.id,
      recordedById: farmerUser.id,
    }),
  );

  const e2Hash = createHash('sha256').update(JSON.stringify({ batch: rootBatch.id, step: 'QC' })).digest('hex');
  await eventRepo.save(
    eventRepo.create({
      batchId: rootBatch.id,
      type: EventType.QUALITY_CHECK,
      location: 'Farm Packhouse Station 1',
      data: { brixReading: 22.4, pesticideResiduePPM: 0.00, weightUniformity: '98%' },
      notes: 'Passed zero-chemical export grade quality inspection.',
      eventHash: e2Hash,
      organizationId: farmOrg.id,
      recordedById: farmerUser.id,
    }),
  );

  // 5. Lineage Split
  console.log('✂️ Performing batch split (5,000 KG to Processor, 5,000 KG to Direct Export)...');
  const childBatchProcessed = await batchRepo.save(
    batchRepo.create({
      batchCode: 'TC-2026-MANGO-RAW-LOT1',
      productId: rawMango.id,
      quantity: 5000,
      productionDate: new Date('2026-05-10'),
      expiryDate: new Date('2026-06-10'),
      originLocation: 'Orchard Block 4B, Ratnagiri',
      status: BatchStatus.CONSUMED,
      originOrgId: farmOrg.id,
      custodianId: processorOrg.id,
    }),
  );

  const childBatchExport = await batchRepo.save(
    batchRepo.create({
      batchCode: 'TC-2026-MANGO-RAW-LOT2-EXPORT',
      productId: rawMango.id,
      quantity: 5000,
      productionDate: new Date('2026-05-10'),
      expiryDate: new Date('2026-06-10'),
      originLocation: 'Orchard Block 4B, Ratnagiri',
      status: BatchStatus.ACTIVE,
      originOrgId: farmOrg.id,
      custodianId: farmOrg.id,
    }),
  );

  // Record Split Lineage Edges
  await lineageRepo.save([
    lineageRepo.create({ parentBatchId: rootBatch.id, childBatchId: childBatchProcessed.id, type: 'SPLIT' }),
    lineageRepo.create({ parentBatchId: rootBatch.id, childBatchId: childBatchExport.id, type: 'SPLIT' }),
  ]);

  // Transfer from Farm to Processor
  await transferRepo.save(
    transferRepo.create({
      batchId: childBatchProcessed.id,
      senderOrgId: farmOrg.id,
      receiverOrgId: processorOrg.id,
      status: TransferStatus.ACCEPTED,
      initiatedById: farmerUser.id,
      blockchainTxHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
    }),
  );

  // 6. Processing & Merge into Puree & Final Consumer Juice
  console.log('🏭 Processing into Aseptic Puree & Packaging into Consumer Nectar...');
  const pulpBatch = await batchRepo.save(
    batchRepo.create({
      batchCode: 'TC-2026-PULP-BATCH-99',
      productId: mangoPulp.id,
      quantity: 4200,
      productionDate: new Date('2026-05-15'),
      expiryDate: new Date('2027-05-15'),
      originLocation: 'Pune Processing Plant line 2',
      status: BatchStatus.CONSUMED,
      originOrgId: processorOrg.id,
      custodianId: processorOrg.id,
    }),
  );

  await lineageRepo.save(
    lineageRepo.create({ parentBatchId: childBatchProcessed.id, childBatchId: pulpBatch.id, type: 'MERGE' }),
  );

  // Final Finished Consumer Bottles Batch
  const finalBottleBatch = await batchRepo.save(
    batchRepo.create({
      batchCode: 'TC-2026-PASSPORT-DEMO-01',
      productId: mangoJuiceBottle.id,
      quantity: 4200,
      productionDate: new Date('2026-05-18'),
      expiryDate: new Date('2027-05-18'),
      originLocation: 'Pune Bottling Line A',
      status: BatchStatus.ACTIVE,
      originOrgId: processorOrg.id,
      custodianId: retailOrg.id,
      blockchainTxHash: '0x5b38da6a701c568545dcfcb03fcb875f56beddc48a60421295b9dd149c95d901',
    }),
  );

  await lineageRepo.save(
    lineageRepo.create({ parentBatchId: pulpBatch.id, childBatchId: finalBottleBatch.id, type: 'SPLIT' }),
  );

  // 7. Events on Consumer Batch (Cold Storage, Transport, Retail Shelf)
  const e3Hash = createHash('sha256').update(JSON.stringify({ batch: finalBottleBatch.id, step: 'PASTEURIZE' })).digest('hex');
  await eventRepo.save(
    eventRepo.create({
      batchId: finalBottleBatch.id,
      type: EventType.PROCESSED,
      location: 'Pune High-Pressure Thermal Facility',
      data: { pasteurizationTemp: '92C', retentionSeconds: 15, sealIntegrity: 'VERIFIED' },
      notes: 'Flash pasteurized and aseptically packaged in eco-glass containers.',
      eventHash: e3Hash,
      organizationId: processorOrg.id,
      recordedById: processorUser.id,
    }),
  );

  const e4Hash = createHash('sha256').update(JSON.stringify({ batch: finalBottleBatch.id, step: 'COLD_CHAIN' })).digest('hex');
  await eventRepo.save(
    eventRepo.create({
      batchId: finalBottleBatch.id,
      type: EventType.SHIPPED,
      location: 'Reefer Truck MH-12-TC-9000 (En route to Mumbai)',
      data: { reeferSetpointTemp: '4.0C', liveGpsCoords: '18.5204N, 73.8567E', telemetryLogInterval: '5m' },
      notes: 'Active IoT temperature monitoring. Zero temperature excursions observed.',
      eventHash: e4Hash,
      organizationId: logisticsOrg.id,
      recordedById: distributorUser.id,
    }),
  );

  const e5Hash = createHash('sha256').update(JSON.stringify({ batch: finalBottleBatch.id, step: 'RETAIL_RECEIVE' })).digest('hex');
  await eventRepo.save(
    eventRepo.create({
      batchId: finalBottleBatch.id,
      type: EventType.RECEIVED,
      location: 'FreshMart Supermarket, Bandra Store #12',
      data: { shelfLocation: 'Aisle 3 - Chilled Organic Beverages', receivedQuantity: 4200 },
      notes: 'Stocked on refrigerated display shelves ready for consumers.',
      eventHash: e5Hash,
      organizationId: retailOrg.id,
      recordedById: retailerUser.id,
    }),
  );

  console.log('✅ TraceChain Seeding completed successfully!');
  console.log('================================================================');
  console.log('🔑 TEST CREDENTIALS:');
  console.log('   Admin:        admin@tracechain.io             / Password123!');
  console.log('   Farm:         farmer.raj@orchards.com         / Password123!');
  console.log('   Processor:    processor.vikram@apexfoods.com  / Password123!');
  console.log('   Logistics:    logistics.anil@coldlink.com     / Password123!');
  console.log('   Retailer:     retailer.meera@freshmart.com    / Password123!');
  console.log('================================================================');
  console.log(`📱 DEMO DIGITAL PRODUCT PASSPORT BATCH CODE: TC-2026-PASSPORT-DEMO-01`);
  console.log(`🔗 Consumer Passport URL: http://localhost:3000/api/public/passport/TC-2026-PASSPORT-DEMO-01`);
  console.log(`📸 QR Code Image URL:     http://localhost:3000/api/public/passport/TC-2026-PASSPORT-DEMO-01/qr`);
  console.log('================================================================');

  await app.close();
}

seed().catch((err) => {
  console.error('❌ Seeding failed:', err);
  process.exit(1);
});
