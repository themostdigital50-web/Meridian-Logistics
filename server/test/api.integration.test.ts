import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import type { PrismaClient, Role } from '@prisma/client';
import {
  EtaConfidence,
  MilestoneCode,
  Role as PrismaRole,
  ShipmentStatus,
  TrackingSource,
} from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const serverRoot = path.resolve(__dirname, '..');
const schemaPath = path.join(serverRoot, 'prisma', 'schema.prisma');
const testDbPath = path.join(serverRoot, 'prisma', 'test.db');
const databaseUrl = `file:${testDbPath.replace(/\\/g, '/')}`;
const jwtSecret = 'backend-test-secret';

process.env.DATABASE_URL = databaseUrl;
process.env.JWT_SECRET = jwtSecret;
process.env.CORS_ORIGIN = 'http://127.0.0.1:5173,http://localhost:5173';

let app: Express;
let prisma: PrismaClient;

interface SeedUser {
  id: string;
  email: string;
  role: Role;
  warehouseId: string;
}

let admin: SeedUser;
let manager: SeedUser;
let employee: SeedUser;
let otherEmployee: SeedUser;
let productId: string;
let jnbWarehouseId: string;
let cptWarehouseId: string;

const auth = (user: SeedUser): string =>
  `Bearer ${jwt.sign(
    { userId: user.id, email: user.email, role: user.role, warehouseId: user.warehouseId },
    jwtSecret,
  )}`;

const clearDatabase = async (): Promise<void> => {
  await prisma.activityLog.deleteMany();
  await prisma.shipmentMilestone.deleteMany();
  await prisma.shipmentTrackingPoint.deleteMany();
  await prisma.shipmentHistory.deleteMany();
  await prisma.shipmentItem.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.inventoryStock.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();
  await prisma.warehouse.deleteMany();
};

const seed = async (): Promise<void> => {
  await clearDatabase();

  const passwordHash = bcrypt.hashSync('password123', 4);
  const jnb = await prisma.warehouse.create({
    data: {
      code: 'WH-JNB',
      name: 'Johannesburg Central Hub',
      location: 'Johannesburg',
      address: '14 Logistics Avenue',
      latitude: -26.1367,
      longitude: 28.2411,
    },
  });
  const cpt = await prisma.warehouse.create({
    data: {
      code: 'WH-CPT',
      name: 'Cape Town Distribution Center',
      location: 'Cape Town',
      address: '88 Harbour Road',
      latitude: -33.9249,
      longitude: 18.4241,
    },
  });

  jnbWarehouseId = jnb.id;
  cptWarehouseId = cpt.id;

  const makeUser = async (
    fullName: string,
    email: string,
    role: Role,
    warehouseId: string,
  ): Promise<SeedUser> => {
    const created = await prisma.user.create({
      data: { fullName, email, passwordHash, role, warehouseId },
    });
    return { id: created.id, email, role, warehouseId };
  };

  admin = await makeUser('Admin User', 'admin@example.test', PrismaRole.ADMIN, jnb.id);
  manager = await makeUser('Manager User', 'manager@example.test', PrismaRole.MANAGER, jnb.id);
  employee = await makeUser('Employee User', 'employee@example.test', PrismaRole.EMPLOYEE, jnb.id);
  otherEmployee = await makeUser(
    'Other Employee',
    'other@example.test',
    PrismaRole.EMPLOYEE,
    cpt.id,
  );

  const product = await prisma.product.create({
    data: {
      sku: 'SKU-MECH-042',
      name: 'Heavy-Duty Bearing',
      category: 'Mechanical',
      reorderLevel: 5,
      unit: 'units',
    },
  });
  productId = product.id;

  await prisma.inventoryStock.createMany({
    data: [
      { warehouseId: jnb.id, productId, quantity: 10 },
      { warehouseId: cpt.id, productId, quantity: 20 },
    ],
  });
};

const createShipment = async (
  warehouseId: string,
  referenceNumber: string,
  createdById: string,
  destinationWarehouseId?: string | null,
) =>
  prisma.shipment.create({
    data: {
      referenceNumber,
      originWarehouseId: warehouseId,
      destinationAddress: '1 Destination Street',
      destinationWarehouseId: destinationWarehouseId ?? null,
      expectedDelivery: new Date(Date.now() + 86_400_000),
      createdById,
      plannedDistanceKm: destinationWarehouseId ? 1420 : null,
      progressPercent: 5,
      estimatedArrival: new Date(Date.now() + 86_400_000),
      etaConfidence: EtaConfidence.LOW,
      history: { create: { newStatus: ShipmentStatus.PENDING, updatedById: createdById } },
      milestones: { create: { code: MilestoneCode.CREATED, createdById } },
    },
  });

beforeAll(async () => {
  mkdirSync(path.dirname(testDbPath), { recursive: true });
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    if (existsSync(`${testDbPath}${suffix}`)) rmSync(`${testDbPath}${suffix}`);
  }

  execFileSync(
    process.execPath,
    [path.join(serverRoot, 'node_modules', 'prisma', 'build', 'index.js'), 'db', 'push', '--schema', schemaPath, '--skip-generate'],
    { cwd: serverRoot, env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: 'pipe' },
  );

  const module = await import('../src/index');
  app = module.app;
  prisma = module.prisma;
});

afterAll(async () => {
  await prisma?.$disconnect();
});

beforeEach(async () => {
  await seed();
});

describe('authentication', () => {
  it('requires a bearer token', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer not-a-jwt').expect(403);
  });

  it('accepts valid JWTs and returns current user details', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', auth(employee))
      .expect(200);

    expect(response.body).toMatchObject({ id: employee.id, email: employee.email, role: 'EMPLOYEE' });
  });

  it('logs in with email/password and rejects bad credentials', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: admin.email, password: 'password123' })
      .expect(200);

    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({ id: admin.id, role: 'ADMIN', warehouseId: jnbWarehouseId });

    await request(app)
      .post('/api/auth/login')
      .send({ email: admin.email, password: 'wrong' })
      .expect(401);
    await request(app).post('/api/auth/login').send({ email: admin.email }).expect(400);
  });
});

describe('RBAC', () => {
  it('protects manager employee and report routes', async () => {
    await request(app).get('/api/employees').set('Authorization', auth(employee)).expect(403);
    await request(app).get('/api/employees').set('Authorization', auth(manager)).expect(200);
    await request(app).get('/api/employees').set('Authorization', auth(admin)).expect(200);

    await request(app).get('/api/employees').expect(401);
    await request(app).get('/api/reports/summary').set('Authorization', auth(employee)).expect(403);
    await request(app).get('/api/reports/summary').set('Authorization', auth(manager)).expect(200);

    await request(app)
      .post('/api/employees')
      .set('Authorization', auth(manager))
      .send({ fullName: 'Nope', email: 'nope@example.test', password: 'password123', role: 'EMPLOYEE', warehouseId: jnbWarehouseId })
      .expect(403);
  });

  it('limits product creation to managers and admins', async () => {
    await request(app)
      .post('/api/products')
      .set('Authorization', auth(employee))
      .send({ sku: 'EMP-SKU', name: 'Employee Product', category: 'Test' })
      .expect(403);

    await request(app)
      .post('/api/products')
      .set('Authorization', auth(manager))
      .send({ sku: 'MGR-SKU', name: 'Manager Product', category: 'Test' })
      .expect(201);
  });
});

describe('warehouse scoping', () => {
  it('locks non-admins to their own warehouse for shipment lists', async () => {
    await createShipment(jnbWarehouseId, 'SHP-JNB-1', admin.id);
    await createShipment(cptWarehouseId, 'SHP-CPT-1', otherEmployee.id);

    const adminResponse = await request(app)
      .get('/api/shipments?warehouseId=ALL')
      .set('Authorization', auth(admin))
      .expect(200);
    expect(adminResponse.body).toHaveLength(2);

    const adminScopedResponse = await request(app)
      .get(`/api/shipments?warehouseId=${cptWarehouseId}`)
      .set('Authorization', auth(admin))
      .expect(200);
    expect(adminScopedResponse.body).toHaveLength(1);
    expect(adminScopedResponse.body[0].originWarehouseId).toBe(cptWarehouseId);

    const employeeResponse = await request(app)
      .get(`/api/shipments?warehouseId=${cptWarehouseId}`)
      .set('Authorization', auth(employee))
      .expect(200);
    expect(employeeResponse.body).toHaveLength(1);
    expect(employeeResponse.body[0].originWarehouseId).toBe(jnbWarehouseId);
  });

  it('locks inventory reads and adjustments to the caller warehouse unless admin', async () => {
    const cptStock = await prisma.inventoryStock.findFirstOrThrow({ where: { warehouseId: cptWarehouseId } });

    const inventoryResponse = await request(app)
      .get(`/api/inventory?warehouseId=${cptWarehouseId}`)
      .set('Authorization', auth(employee))
      .expect(200);
    expect(inventoryResponse.body.every((item: { warehouseId: string }) => item.warehouseId === jnbWarehouseId)).toBe(true);

    await request(app)
      .patch(`/api/inventory/${cptStock.id}`)
      .set('Authorization', auth(employee))
      .send({ type: 'IN', quantityChange: 3 })
      .expect(403);

    const unchanged = await prisma.inventoryStock.findUniqueOrThrow({ where: { id: cptStock.id } });
    expect(unchanged.quantity).toBe(20);

    await request(app)
      .patch(`/api/inventory/${cptStock.id}`)
      .set('Authorization', auth(admin))
      .send({ type: 'IN', quantityChange: 3 })
      .expect(200);
  });
});

describe('shipment lifecycle', () => {
  it('creates a shipment with initial history and activity', async () => {
    const response = await request(app)
      .post('/api/shipments')
      .set('Authorization', auth(employee))
      .send({
        destinationAddress: '2 Client Street',
        expectedDelivery: new Date(Date.now() + 86_400_000).toISOString(),
        items: [{ productId, quantity: 2 }],
      })
      .expect(201);

    expect(response.body).toMatchObject({
      originWarehouseId: jnbWarehouseId,
      destinationAddress: '2 Client Street',
      status: 'PENDING',
      createdById: employee.id,
    });
    expect(response.body.referenceNumber).toMatch(/^SHP-\d{4}-\d{4}$/);
    expect(response.body.items).toHaveLength(1);

    const historyCount = await prisma.shipmentHistory.count({ where: { shipmentId: response.body.id } });
    expect(historyCount).toBe(1);
    const activityCount = await prisma.activityLog.count({ where: { actionType: 'SHIPMENT_CREATED' } });
    expect(activityCount).toBe(1);
  });

  it('rejects missing destination/date and invalid products', async () => {
    await request(app)
      .post('/api/shipments')
      .set('Authorization', auth(employee))
      .send({ expectedDelivery: new Date().toISOString() })
      .expect(400);

    await request(app)
      .post('/api/shipments')
      .set('Authorization', auth(employee))
      .send({ destinationAddress: 'X' })
      .expect(400);

    await request(app)
      .post('/api/shipments')
      .set('Authorization', auth(employee))
      .send({
        destinationAddress: 'X',
        expectedDelivery: new Date().toISOString(),
        items: [{ productId: 'missing-product', quantity: 1 }],
      })
      .expect(400);
  });

  it('updates shipment status, records history, and rejects invalid status', async () => {
    const shipment = await createShipment(jnbWarehouseId, 'SHP-STATUS-1', employee.id);

    const response = await request(app)
      .patch(`/api/shipments/${shipment.id}/status`)
      .set('Authorization', auth(employee))
      .send({ status: 'IN_TRANSIT', notes: 'Left warehouse' })
      .expect(200);

    expect(response.body.status).toBe('IN_TRANSIT');
    const history = await prisma.shipmentHistory.findMany({ where: { shipmentId: shipment.id } });
    expect(history.some((entry) => entry.newStatus === 'IN_TRANSIT' && entry.notes === 'Left warehouse')).toBe(true);

    await request(app)
      .patch(`/api/shipments/${shipment.id}/status`)
      .set('Authorization', auth(employee))
      .send({ status: 'NOT_A_STATUS' })
      .expect(400);
    await request(app)
      .patch('/api/shipments/missing/status')
      .set('Authorization', auth(employee))
      .send({ status: 'DELIVERED' })
      .expect(404);
  });
});

describe('inventory movements', () => {
  it('applies stock changes, records immutable movement and activity, and clamps below zero', async () => {
    const stock = await prisma.inventoryStock.findFirstOrThrow({ where: { warehouseId: jnbWarehouseId } });

    const response = await request(app)
      .patch(`/api/inventory/${stock.id}`)
      .set('Authorization', auth(employee))
      .send({ type: 'IN', quantityChange: 5, reason: 'Received delivery' })
      .expect(200);

    expect(response.body.quantity).toBe(15);

    const movement = await prisma.stockMovement.findFirstOrThrow({ where: { inventoryStockId: stock.id } });
    expect(movement).toMatchObject({
      type: 'IN',
      quantity: 5,
      previousQuantity: 10,
      newQuantity: 15,
      reason: 'Received delivery',
      performedById: employee.id,
    });
    expect(await prisma.activityLog.count({ where: { actionType: 'STOCK_ADDED' } })).toBe(1);

    await request(app)
      .patch(`/api/inventory/${stock.id}`)
      .set('Authorization', auth(employee))
      .send({ type: 'OUT', quantityChange: 999 })
      .expect(200);
    const clamped = await prisma.inventoryStock.findUniqueOrThrow({ where: { id: stock.id } });
    expect(clamped.quantity).toBe(0);
  });

  it('rejects invalid movement payloads', async () => {
    const stock = await prisma.inventoryStock.findFirstOrThrow({ where: { warehouseId: jnbWarehouseId } });

    await request(app)
      .patch(`/api/inventory/${stock.id}`)
      .set('Authorization', auth(employee))
      .send({ type: 'IN', quantityChange: 0 })
      .expect(400);
    await request(app)
      .patch(`/api/inventory/${stock.id}`)
      .set('Authorization', auth(employee))
      .send({ type: 'BAD', quantityChange: 1 })
      .expect(400);
    await request(app)
      .patch(`/api/inventory/${stock.id}`)
      .set('Authorization', auth(employee))
      .send({ type: 'IN', quantityChange: 'abc' })
      .expect(400);
  });
});

describe('shipment tracking', () => {
  it('returns an empty tracking summary with seeded milestones', async () => {
    const shipment = await createShipment(jnbWarehouseId, 'SHP-TRACK-1', admin.id, cptWarehouseId);

    const response = await request(app)
      .get(`/api/shipments/${shipment.id}/tracking`)
      .set('Authorization', auth(employee))
      .expect(200);

    expect(response.body).toMatchObject({
      shipmentId: shipment.id,
      referenceNumber: 'SHP-TRACK-1',
      progressPercent: 5,
      plannedDistanceKm: 1420,
    });
    expect(response.body.milestones.map((item: { code: string }) => item.code)).toContain('CREATED');
    expect(response.body.origin.code).toBe('WH-JNB');
    expect(response.body.destination.code).toBe('WH-CPT');
  });

  it('accepts GPS pings, infers milestones, advances progress, and updates ETA', async () => {
    const shipment = await createShipment(jnbWarehouseId, 'SHP-TRACK-2', admin.id, cptWarehouseId);

    await request(app)
      .post(`/api/shipments/${shipment.id}/location`)
      .set('Authorization', auth(employee))
      .send({ latitude: -26.14, longitude: 28.24, speedKph: 42, source: 'DRIVER' })
      .expect(200);

    const afterPickup = await prisma.shipment.findUniqueOrThrow({
      where: { id: shipment.id },
      include: { milestones: true, trackingPoints: true },
    });
    expect(afterPickup.trackingPoints).toHaveLength(1);
    expect(afterPickup.milestones.map((item) => item.code)).toContain('PICKED_UP');

    const simulated = await request(app)
      .post(`/api/shipments/${shipment.id}/tracking/simulate`)
      .set('Authorization', auth(employee))
      .expect(200);

    expect(simulated.body.trail).toHaveLength(2);
    expect(simulated.body.progressPercent).toBeGreaterThan(5);
    expect(simulated.body.estimatedArrival).toEqual(expect.any(String));

    const final = await prisma.shipment.findUniqueOrThrow({
      where: { id: shipment.id },
      include: { milestones: true },
    });
    expect(final.milestones.map((item) => item.code)).toContain('DEPARTED_ORIGIN');
    expect(final.progressPercent).toBeGreaterThan(5);
  });

  it('rejects invalid coordinates and out-of-warehouse tracking writes', async () => {
    const shipment = await createShipment(jnbWarehouseId, 'SHP-TRACK-3', admin.id);

    await request(app)
      .post(`/api/shipments/${shipment.id}/location`)
      .set('Authorization', auth(employee))
      .send({ latitude: 100, longitude: 28 })
      .expect(400);

    await request(app)
      .post(`/api/shipments/${shipment.id}/location`)
      .set('Authorization', auth(otherEmployee))
      .send({ latitude: -26.14, longitude: 28.24 })
      .expect(403);

    await request(app)
      .get(`/api/shipments/${shipment.id}/tracking`)
      .set('Authorization', auth(otherEmployee))
      .expect(403);
  });
});

describe('SSE endpoint', () => {
  it('rejects missing and invalid tokens', async () => {
    await request(app).get('/api/events').expect(401);
    await request(app).get('/api/events?token=nope').expect(403);
  });
});
