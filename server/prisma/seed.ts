import {
  PrismaClient,
  Role,
  ShipmentStatus,
  ActivityType,
  StockMovementType,
  MilestoneCode,
  EtaConfidence,
  TrackingSource,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { config } from 'dotenv';

config();

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  await prisma.activityLog.deleteMany();
  await prisma.shipmentMilestone.deleteMany();
  await prisma.shipmentTrackingPoint.deleteMany();
  await prisma.shipmentHistory.deleteMany();
  await prisma.shipmentItem.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.inventoryStock.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();
  await prisma.warehouse.deleteMany();

  const whJNB = await prisma.warehouse.create({
    data: {
      code: 'WH-JNB',
      name: 'Johannesburg Central Hub',
      location: 'Johannesburg, Gauteng',
      address: '14 Logistics Avenue, Aeroport, Kempton Park',
      latitude: -26.1367,
      longitude: 28.2411,
    },
  });

  const whCPT = await prisma.warehouse.create({
    data: {
      code: 'WH-CPT',
      name: 'Cape Town Distribution Center',
      location: 'Cape Town, Western Cape',
      address: '88 Harbour Road, Bellville South',
      latitude: -33.9249,
      longitude: 18.4241,
    },
  });

  const whDBN = await prisma.warehouse.create({
    data: {
      code: 'WH-DBN',
      name: 'Durban Port Terminal',
      location: 'Durban, KwaZulu-Natal',
      address: '4 Bayhead Road, Maydon Wharf',
      latitude: -29.8587,
      longitude: 31.0218,
    },
  });

  console.log('✅ Warehouses created');

  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await prisma.user.create({
    data: {
      fullName: 'System Administrator',
      email: 'admin@logistics.com',
      passwordHash,
      role: Role.ADMIN,
      warehouseId: whJNB.id,
    },
  });

  const managerJNB = await prisma.user.create({
    data: {
      fullName: 'Sarah Jenkins (JNB Mgr)',
      email: 'manager.jnb@logistics.com',
      passwordHash,
      role: Role.MANAGER,
      warehouseId: whJNB.id,
    },
  });

  const managerCPT = await prisma.user.create({
    data: {
      fullName: 'David Molefe (CPT Mgr)',
      email: 'manager.cpt@logistics.com',
      passwordHash,
      role: Role.MANAGER,
      warehouseId: whCPT.id,
    },
  });

  const employeeJNB = await prisma.user.create({
    data: {
      fullName: 'John Worker (JNB)',
      email: 'employee.jnb@logistics.com',
      passwordHash,
      role: Role.EMPLOYEE,
      warehouseId: whJNB.id,
    },
  });

  console.log('✅ Users created');

  const p1 = await prisma.product.create({
    data: {
      sku: 'SKU-ELEC-001',
      name: 'Industrial Lithium Battery 24V',
      description: 'High capacity power cell for AGVs',
      category: 'Electronics',
      reorderLevel: 15,
      unit: 'pcs',
    },
  });

  const p2 = await prisma.product.create({
    data: {
      sku: 'SKU-MECH-042',
      name: 'Heavy Duty Pallet Jack (3T)',
      description: 'Hydraulic steel pallet mover',
      category: 'Hardware',
      reorderLevel: 5,
      unit: 'units',
    },
  });

  const p3 = await prisma.product.create({
    data: {
      sku: 'SKU-PACK-109',
      name: 'Corrugated Shipping Cartons (L)',
      description: 'Double walled industrial box',
      category: 'Packaging',
      reorderLevel: 100,
      unit: 'bundles',
    },
  });

  const p4 = await prisma.product.create({
    data: {
      sku: 'SKU-SAFE-012',
      name: 'High-Vis Safety Vest (XL)',
      description: 'Reflective safety apparel',
      category: 'Safety',
      reorderLevel: 30,
      unit: 'pcs',
    },
  });

  console.log('✅ Products created');

  await prisma.inventoryStock.createMany({
    data: [
      { warehouseId: whJNB.id, productId: p1.id, quantity: 24 },
      { warehouseId: whJNB.id, productId: p2.id, quantity: 3 },
      { warehouseId: whJNB.id, productId: p3.id, quantity: 80 },
      { warehouseId: whJNB.id, productId: p4.id, quantity: 45 },
      { warehouseId: whCPT.id, productId: p1.id, quantity: 8 },
      { warehouseId: whCPT.id, productId: p2.id, quantity: 12 },
      { warehouseId: whCPT.id, productId: p3.id, quantity: 220 },
      { warehouseId: whCPT.id, productId: p4.id, quantity: 15 },
      { warehouseId: whDBN.id, productId: p1.id, quantity: 30 },
      { warehouseId: whDBN.id, productId: p2.id, quantity: 6 },
      { warehouseId: whDBN.id, productId: p3.id, quantity: 110 },
      { warehouseId: whDBN.id, productId: p4.id, quantity: 50 },
    ],
  });

  console.log('✅ Inventory initialized');

  // Seed a short history of stock movements so movement reports have data.
  await prisma.stockMovement.createMany({
    data: [
      {
        inventoryStockId: (await prisma.inventoryStock.findFirst({ where: { warehouseId: whJNB.id, productId: p1.id } }))!.id,
        warehouseId: whJNB.id,
        productId: p1.id,
        type: StockMovementType.IN,
        quantity: 30,
        previousQuantity: 0,
        newQuantity: 30,
        reason: 'Initial stock receipt',
        performedById: managerJNB.id,
      },
      {
        inventoryStockId: (await prisma.inventoryStock.findFirst({ where: { warehouseId: whJNB.id, productId: p1.id } }))!.id,
        warehouseId: whJNB.id,
        productId: p1.id,
        type: StockMovementType.OUT,
        quantity: 6,
        previousQuantity: 30,
        newQuantity: 24,
        reason: 'Issued to assembly line',
        performedById: employeeJNB.id,
      },
      {
        inventoryStockId: (await prisma.inventoryStock.findFirst({ where: { warehouseId: whJNB.id, productId: p2.id } }))!.id,
        warehouseId: whJNB.id,
        productId: p2.id,
        type: StockMovementType.OUT,
        quantity: 7,
        previousQuantity: 10,
        newQuantity: 3,
        reason: 'Customer order fulfilment',
        performedById: employeeJNB.id,
      },
      {
        inventoryStockId: (await prisma.inventoryStock.findFirst({ where: { warehouseId: whCPT.id, productId: p3.id } }))!.id,
        warehouseId: whCPT.id,
        productId: p3.id,
        type: StockMovementType.IN,
        quantity: 220,
        previousQuantity: 0,
        newQuantity: 220,
        reason: 'Supplier delivery',
        performedById: managerCPT.id,
      },
    ],
  });

  console.log('✅ Stock movements recorded');

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const pastDue = new Date(now.getTime() - 48 * 60 * 60 * 1000);

  const shp1 = await prisma.shipment.create({
    data: {
      referenceNumber: 'SHP-2026-0001',
      originWarehouseId: whJNB.id,
      destinationAddress: '120 Long Street, Cape Town',
      destinationWarehouseId: whCPT.id,
      status: ShipmentStatus.IN_TRANSIT,
      expectedDelivery: tomorrow,
      createdById: employeeJNB.id,
      plannedDistanceKm: 1420,
      travelledKm: 430,
      progressPercent: 30,
      estimatedArrival: new Date(now.getTime() + 16 * 60 * 60 * 1000),
      etaConfidence: EtaConfidence.HIGH,
      items: {
        create: [
          { productId: p1.id, quantity: 5 },
          { productId: p2.id, quantity: 2 },
        ],
      },
      history: {
        create: [
          {
            previousStatus: null,
            newStatus: ShipmentStatus.PENDING,
            updatedById: employeeJNB.id,
            notes: 'Registered at JNB hub.',
            timestamp: yesterday,
          },
          {
            previousStatus: ShipmentStatus.PENDING,
            newStatus: ShipmentStatus.IN_TRANSIT,
            updatedById: managerJNB.id,
            notes: 'Dispatched via Express Freight.',
            timestamp: now,
          },
        ],
      },
    },
  });

  const shp2 = await prisma.shipment.create({
    data: {
      referenceNumber: 'SHP-2026-0002',
      originWarehouseId: whJNB.id,
      destinationAddress: '55 Victoria Embankment, Durban',
      destinationWarehouseId: whDBN.id,
      status: ShipmentStatus.DELAYED,
      expectedDelivery: pastDue,
      createdById: employeeJNB.id,
      plannedDistanceKm: 690,
      travelledKm: 180,
      progressPercent: 26,
      estimatedArrival: new Date(now.getTime() + 9 * 60 * 60 * 1000),
      etaConfidence: EtaConfidence.MEDIUM,
      items: {
        create: [
          { productId: p3.id, quantity: 50 },
        ],
      },
      history: {
        create: [
          {
            previousStatus: null,
            newStatus: ShipmentStatus.PENDING,
            updatedById: employeeJNB.id,
            notes: 'Created at JNB.',
            timestamp: pastDue,
          },
          {
            previousStatus: ShipmentStatus.PENDING,
            newStatus: ShipmentStatus.DELAYED,
            updatedById: managerJNB.id,
            notes: 'Delayed due to weather roadblock.',
            timestamp: now,
          },
        ],
      },
    },
  });

  await prisma.shipmentTrackingPoint.createMany({
    data: [
      {
        shipmentId: shp1.id,
        latitude: -26.9165,
        longitude: 27.2717,
        speedKph: 62,
        accuracyMeters: 25,
        source: TrackingSource.SIMULATED,
        capturedAt: new Date(now.getTime() - 60 * 60 * 1000),
      },
      {
        shipmentId: shp1.id,
        latitude: -27.6963,
        longitude: 26.3023,
        speedKph: 71,
        accuracyMeters: 18,
        source: TrackingSource.SIMULATED,
        capturedAt: new Date(now.getTime() - 30 * 60 * 1000),
      },
      {
        shipmentId: shp1.id,
        latitude: -28.4762,
        longitude: 25.3329,
        speedKph: 68,
        accuracyMeters: 20,
        source: TrackingSource.SIMULATED,
        capturedAt: now,
      },
    ],
  });

  await prisma.shipmentMilestone.createMany({
    data: [
      {
        shipmentId: shp1.id,
        code: MilestoneCode.CREATED,
        createdById: employeeJNB.id,
        occurredAt: yesterday,
        note: 'Shipment registered at Johannesburg hub.',
      },
      {
        shipmentId: shp1.id,
        code: MilestoneCode.PICKED_UP,
        createdById: managerJNB.id,
        occurredAt: new Date(now.getTime() - 90 * 60 * 1000),
        note: 'Loaded onto express freight.',
      },
      {
        shipmentId: shp1.id,
        code: MilestoneCode.DEPARTED_ORIGIN,
        createdById: managerJNB.id,
        occurredAt: new Date(now.getTime() - 70 * 60 * 1000),
        note: 'Left Johannesburg central hub.',
      },
      {
        shipmentId: shp2.id,
        code: MilestoneCode.CREATED,
        createdById: employeeJNB.id,
        occurredAt: pastDue,
        note: 'Shipment registered at Johannesburg hub.',
      },
    ],
  });

  console.log('✅ Shipments created');

  await prisma.activityLog.createMany({
    data: [
      {
        userId: admin.id,
        warehouseId: whJNB.id,
        actionType: ActivityType.LOGIN,
        description: 'Admin logged into system.',
      },
      {
        userId: managerJNB.id,
        warehouseId: whJNB.id,
        actionType: ActivityType.SHIPMENT_UPDATED,
        description: 'Marked shipment SHP-2026-0002 as DELAYED.',
      },
    ],
  });

  console.log('🎉 Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
