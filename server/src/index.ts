import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  Prisma,
  PrismaClient,
  Role,
  ShipmentStatus,
  ActivityType,
  EtaConfidence,
  MilestoneCode,
  StockMovementType,
  TrackingSource,
} from '@prisma/client';
import { addEventClient, broadcast, removeEventClient } from './events';
import { calculateTrackingSnapshot, deriveMilestones, haversineKm } from './tracking';

dotenv.config();

const prisma = new PrismaClient();
const app = express();

/** Comma-separated allow-list. Defaults to the local Vite dev origins. */
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://127.0.0.1:5173,http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // No Origin header => not a browser cross-origin request (curl, mobile, server-to-server).
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  }),
);
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-logistics-key-2026';
const PORT = Number(process.env.PORT) || 5000;

/* -------------------------------------------------------------------------- */
/*  Types & helpers                                                            */
/* -------------------------------------------------------------------------- */

interface AuthUser {
  userId: string;
  email: string;
  role: Role;
  warehouseId: string;
}

interface AuthRequest extends Request {
  user?: AuthUser;
}

const message = (error: unknown): string =>
  error instanceof Error ? error.message : 'Unexpected server error';

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const authenticateToken = (req: Request, res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  const token = header && header.startsWith('Bearer ') ? header.split(' ')[1] : undefined;

  if (!token) {
    res.status(401).json({ error: 'Access token required' });
    return;
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err || !decoded || typeof decoded !== 'object') {
      res.status(403).json({ error: 'Invalid or expired token' });
      return;
    }
    (req as AuthRequest).user = decoded as AuthUser;
    next();
  });
};

const requireRole =
  (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthRequest).user;
    if (!user || !roles.includes(user.role)) {
      res.status(403).json({ error: 'Access denied: insufficient permissions' });
      return;
    }
    next();
  };

/**
 * Server-Sent Events stream for near-real-time shipment and inventory updates.
 * EventSource cannot send an Authorization header, so the JWT is passed as a query parameter.
 */
app.get('/api/events', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  if (!token) {
    res.status(401).json({ error: 'Access token required' });
    return;
  }

  jwt.verify(token, JWT_SECRET, (error, decoded) => {
    if (error || !decoded || typeof decoded !== 'object') {
      res.status(403).json({ error: 'Invalid or expired token' });
      return;
    }

    const claims = decoded as AuthUser;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');

    const client = addEventClient({
      response: res,
      role: claims.role,
      warehouseId: claims.warehouseId,
    });
    req.on('close', () => removeEventClient(client));
  });
});

/**
 * Returns the warehouse scope for the current request:
 * - ADMIN may select a warehouse or "ALL" (undefined = global).
 * - MANAGER / EMPLOYEE are always locked to their own warehouse.
 */
const scopeFor = (req: Request): string | undefined => {
  const user = (req as AuthRequest).user!;
  if (user.role === Role.ADMIN) {
    const requested = req.query.warehouseId;
    return typeof requested === 'string' && requested && requested !== 'ALL'
      ? requested
      : undefined;
  }
  return user.warehouseId;
};

const shipmentScope = (scope?: string): Prisma.ShipmentWhereInput =>
  scope ? { originWarehouseId: scope } : {};

const inventoryScope = (scope?: string): Prisma.InventoryStockWhereInput =>
  scope ? { warehouseId: scope } : {};

const trackingInclude = {
  originWarehouse: true,
  destinationWarehouse: true,
  trackingPoints: { orderBy: { capturedAt: 'asc' as const } },
  milestones: { orderBy: { occurredAt: 'asc' as const } },
} satisfies Prisma.ShipmentInclude;

type TrackingShipment = Prisma.ShipmentGetPayload<{ include: typeof trackingInclude }>;

const canViewShipment = (user: AuthUser, shipment: { originWarehouseId: string; destinationWarehouseId: string | null }): boolean =>
  user.role === Role.ADMIN ||
  shipment.originWarehouseId === user.warehouseId ||
  shipment.destinationWarehouseId === user.warehouseId;

const serializeTracking = (shipment: TrackingShipment) => {
  const points = shipment.trackingPoints;
  const latest = points[points.length - 1] ?? null;
  return {
    shipmentId: shipment.id,
    referenceNumber: shipment.referenceNumber,
    status: shipment.status,
    progressPercent: shipment.progressPercent,
    travelledKm: shipment.travelledKm,
    plannedDistanceKm: shipment.plannedDistanceKm,
    estimatedArrival: shipment.estimatedArrival,
    etaConfidence: shipment.etaConfidence,
    lastLocationAt: latest?.capturedAt ?? shipment.lastLocationAt,
    origin: {
      name: shipment.originWarehouse.name,
      code: shipment.originWarehouse.code,
      latitude: shipment.originWarehouse.latitude,
      longitude: shipment.originWarehouse.longitude,
    },
    destination: {
      name: shipment.destinationWarehouse?.name ?? null,
      code: shipment.destinationWarehouse?.code ?? null,
      address: shipment.destinationAddress,
      latitude: shipment.destinationWarehouse?.latitude ?? null,
      longitude: shipment.destinationWarehouse?.longitude ?? null,
    },
    latestPoint: latest,
    trail: points.slice(-150),
    milestones: shipment.milestones,
  };
};

/** Recalculates progress/ETA, creates inferred milestones, and persists the snapshot. */
const refreshTracking = async (shipmentId: string, userId: string) => {
  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId }, include: trackingInclude });
  if (!shipment) return null;

  const snapshot = calculateTrackingSnapshot({
    shipment,
    origin: shipment.originWarehouse,
    destination: shipment.destinationWarehouse ?? { latitude: null, longitude: null },
    points: shipment.trackingPoints,
  });

  const latestPoint = shipment.trackingPoints[shipment.trackingPoints.length - 1];
  const codes = deriveMilestones({
    status: shipment.status,
    origin: shipment.originWarehouse,
    destination: shipment.destinationWarehouse ?? { latitude: null, longitude: null },
    point: latestPoint ?? { latitude: null, longitude: null },
    existing: shipment.milestones.map((milestone) => milestone.code),
  });

  const createdCodes = await prisma.$transaction(async (tx) => {
    const created: MilestoneCode[] = [];
    for (const code of codes) {
      if (shipment.milestones.some((milestone) => milestone.code === code)) continue;
      await tx.shipmentMilestone.create({
        data: {
          shipmentId,
          code,
          createdById: userId,
          latitude: latestPoint?.latitude,
          longitude: latestPoint?.longitude,
          note: `Inferred from ${latestPoint ? 'live GPS' : 'shipment status'}.`,
        },
      });
      created.push(code);
    }

    await tx.shipment.update({
      where: { id: shipmentId },
      data: {
        travelledKm: snapshot.travelledKm,
        progressPercent: snapshot.progressPercent,
        estimatedArrival: snapshot.estimatedArrival,
        etaConfidence: snapshot.etaConfidence,
        lastLatitude: latestPoint?.latitude ?? shipment.lastLatitude,
        lastLongitude: latestPoint?.longitude ?? shipment.lastLongitude,
        lastLocationAt: latestPoint?.capturedAt ?? shipment.lastLocationAt,
      },
    });

    return created;
  });

  const updated = await prisma.shipment.findUniqueOrThrow({ where: { id: shipmentId }, include: trackingInclude });
  return { summary: serializeTracking(updated), snapshot, createdCodes };
};

interface IncomingPoint {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  speedKph?: number | null;
  heading?: number | null;
  capturedAt?: Date;
  source: TrackingSource;
}

const recordTrackingPoint = async (shipmentId: string, user: AuthUser, point: IncomingPoint) => {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { originWarehouse: true, destinationWarehouse: true },
  });
  if (!shipment) return { status: 404 as const, error: 'Shipment not found' };
  if (user.role !== Role.ADMIN && shipment.originWarehouseId !== user.warehouseId) {
    return { status: 403 as const, error: 'Access denied: warehouse scope' };
  }

  const created = await prisma.shipmentTrackingPoint.create({
    data: {
      shipmentId,
      latitude: point.latitude,
      longitude: point.longitude,
      accuracyMeters: point.accuracyMeters ?? null,
      speedKph: point.speedKph ?? null,
      heading: point.heading ?? null,
      source: point.source,
      capturedAt: point.capturedAt ?? new Date(),
    },
  });

  const tracking = await refreshTracking(shipmentId, user.userId);
  broadcast(
    'shipment-location',
    {
      shipmentId,
      referenceNumber: shipment.referenceNumber,
      latitude: created.latitude,
      longitude: created.longitude,
      capturedAt: created.capturedAt,
      progressPercent: tracking?.snapshot.progressPercent ?? 0,
      originWarehouseId: shipment.originWarehouseId,
    },
    shipment.originWarehouseId,
  );

  if (tracking) {
    broadcast(
      'eta-updated',
      {
        shipmentId,
        referenceNumber: shipment.referenceNumber,
        progressPercent: tracking.snapshot.progressPercent,
        estimatedArrival: tracking.snapshot.estimatedArrival,
        originWarehouseId: shipment.originWarehouseId,
      },
      shipment.originWarehouseId,
    );
    tracking.createdCodes.forEach((code) =>
      broadcast(
        'shipment-milestone',
        { shipmentId, code, originWarehouseId: shipment.originWarehouseId },
        shipment.originWarehouseId,
      ),
    );
  }

  return { status: 200 as const, summary: tracking?.summary };
};

const logActivity = (
  userId: string,
  warehouseId: string,
  actionType: ActivityType,
  description: string,
) =>
  prisma.activityLog.create({
    data: { userId, warehouseId, actionType, description },
  });

const buildTrend = (dates: Date[], mode: 'daily' | 'monthly') => {
  const buckets = new Map<string, number>();
  const now = new Date();

  if (mode === 'daily') {
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      buckets.set(d.toISOString().slice(0, 10), 0);
    }
    dates.forEach((d) => {
      const key = d.toISOString().slice(0, 10);
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
    });
  } else {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    dates.forEach((d) => {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
    });
  }

  return Array.from(buckets.entries()).map(([label, count]) => ({ label, count }));
};

/* -------------------------------------------------------------------------- */
/*  Authentication                                                             */
/* -------------------------------------------------------------------------- */

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { warehouse: true },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role, warehouseId: user.warehouseId },
      JWT_SECRET,
      { expiresIn: '12h' },
    );

    await logActivity(user.id, user.warehouseId, ActivityType.LOGIN, 'User signed in.');

    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        warehouseId: user.warehouseId,
        warehouse: user.warehouse,
      },
    });
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      include: { warehouse: true },
    });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      warehouseId: user.warehouseId,
      warehouse: user.warehouse,
    });
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/* -------------------------------------------------------------------------- */
/*  Warehouses                                                                 */
/* -------------------------------------------------------------------------- */

app.get('/api/warehouses', authenticateToken, async (_req, res) => {
  try {
    const warehouses = await prisma.warehouse.findMany({ orderBy: { name: 'asc' } });
    res.json(warehouses);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/* -------------------------------------------------------------------------- */
/*  Manager dashboard                                                          */
/* -------------------------------------------------------------------------- */

app.get('/api/dashboard/stats', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const scope = scopeFor(req);
    const shipmentWhere = shipmentScope(scope);
    const inventoryWhere = inventoryScope(scope);
    const activityWhere = scope ? { warehouseId: scope } : {};
    const isManagement = auth.role !== Role.EMPLOYEE;

    const [
      totalShipments,
      incomingShipments,
      pendingShipments,
      inTransitShipments,
      delayedShipments,
      completedShipments,
      inventoryItems,
      delayedShipmentsList,
      activityLogs,
      allShipments,
      warehouses,
    ] = await Promise.all([
      prisma.shipment.count({ where: shipmentWhere }),
      prisma.shipment.count({
        where: scope
          ? { destinationWarehouseId: scope, originWarehouseId: { not: scope } }
          : { destinationWarehouseId: { not: null } },
      }),
      prisma.shipment.count({ where: { ...shipmentWhere, status: ShipmentStatus.PENDING } }),
      prisma.shipment.count({ where: { ...shipmentWhere, status: ShipmentStatus.IN_TRANSIT } }),
      prisma.shipment.count({ where: { ...shipmentWhere, status: ShipmentStatus.DELAYED } }),
      prisma.shipment.count({ where: { ...shipmentWhere, status: ShipmentStatus.DELIVERED } }),
      prisma.inventoryStock.findMany({
        where: inventoryWhere,
        include: { product: true, warehouse: true },
      }),
      prisma.shipment.findMany({
        where: { ...shipmentWhere, status: ShipmentStatus.DELAYED },
        include: { originWarehouse: true, destinationWarehouse: true },
        orderBy: { expectedDelivery: 'asc' },
      }),
      prisma.activityLog.findMany({
        where: activityWhere,
        include: { user: true, warehouse: true },
        orderBy: { timestamp: 'desc' },
        take: 30,
      }),
      prisma.shipment.findMany({
        where: shipmentWhere,
        include: { originWarehouse: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.warehouse.findMany({ orderBy: { name: 'asc' } }),
    ]);

    const outgoingShipments = totalShipments;

    const lowStockItems = inventoryItems
      .filter((item) => item.quantity <= item.product.reorderLevel)
      .map((item) => ({
        id: item.id,
        sku: item.product.sku,
        name: item.product.name,
        quantity: item.quantity,
        reorderLevel: item.product.reorderLevel,
        unit: item.product.unit,
        warehouse: item.warehouse.name,
      }));

    const totalInventoryCount = inventoryItems.reduce((sum, item) => sum + item.quantity, 0);
    const onTimeDeliveries = allShipments.filter(
      (s) =>
        s.status === ShipmentStatus.DELIVERED &&
        s.actualDelivery &&
        s.actualDelivery <= s.expectedDelivery,
    ).length;
    const deliveredCount = allShipments.filter((s) => s.status === ShipmentStatus.DELIVERED).length;
    const onTimeRate = deliveredCount ? Math.round((onTimeDeliveries / deliveredCount) * 100) : 0;

    const activityByUser = new Map<string, { name: string; role: Role; count: number }>();
    activityLogs.forEach((log) => {
      const entry = activityByUser.get(log.userId) ?? {
        name: log.user.fullName,
        role: log.user.role,
        count: 0,
      };
      entry.count += 1;
      activityByUser.set(log.userId, entry);
    });
    const employeeActivity = Array.from(activityByUser.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const warehouseActivity = warehouses
      .filter((wh) => !scope || wh.id === scope)
      .map((wh) => {
        const whShipments = allShipments.filter((s) => s.originWarehouseId === wh.id);
        return {
          id: wh.id,
          name: wh.name,
          code: wh.code,
          total: whShipments.length,
          delivered: whShipments.filter((s) => s.status === ShipmentStatus.DELIVERED).length,
          delayed: whShipments.filter((s) => s.status === ShipmentStatus.DELAYED).length,
        };
      });

    res.json({
      metrics: {
        totalShipments,
        incomingShipments,
        outgoingShipments,
        pendingShipments,
        inTransitShipments,
        delayedShipments,
        completedShipments,
        totalInventoryCount,
        lowStockCount: lowStockItems.length,
        onTimeRate,
      },
      lowStockItems,
      delayedShipmentsList,
      activityLogs: isManagement ? activityLogs.slice(0, 8) : [],
      employeeActivity: isManagement ? employeeActivity : [],
      warehouseActivity: isManagement ? warehouseActivity : [],
      shipmentTrend: buildTrend(
        allShipments.map((s) => s.createdAt),
        'daily',
      ),
    });
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/* -------------------------------------------------------------------------- */
/*  Shipments                                                                  */
/* -------------------------------------------------------------------------- */

app.get('/api/shipments', authenticateToken, async (req, res) => {
  try {
    const scope = scopeFor(req);
    const { status, search, delayed } = req.query;
    const where: Prisma.ShipmentWhereInput = { ...shipmentScope(scope) };

    if (delayed === 'true') where.status = ShipmentStatus.DELAYED;
    else if (typeof status === 'string' && status && status !== 'ALL') {
      where.status = status as ShipmentStatus;
    }
    if (typeof search === 'string' && search.trim()) {
      const term = search.trim();
      where.OR = [
        { referenceNumber: { contains: term } },
        { destinationAddress: { contains: term } },
        { originWarehouse: { name: { contains: term } } },
        { destinationWarehouse: { name: { contains: term } } },
      ];
    }

    const shipments = await prisma.shipment.findMany({
      where,
      include: {
        originWarehouse: true,
        destinationWarehouse: true,
        createdBy: { select: { fullName: true } },
        items: { include: { product: true } },
        history: { include: { updatedBy: { select: { fullName: true } } }, orderBy: { timestamp: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(shipments);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/shipments/delayed', authenticateToken, async (req, res) => {
  try {
    const scope = scopeFor(req);
    const shipments = await prisma.shipment.findMany({
      where: { ...shipmentScope(scope), status: ShipmentStatus.DELAYED },
      include: {
        originWarehouse: true,
        destinationWarehouse: true,
        createdBy: { select: { fullName: true } },
        items: { include: { product: true } },
        history: { include: { updatedBy: { select: { fullName: true } } }, orderBy: { timestamp: 'desc' } },
      },
      orderBy: { expectedDelivery: 'asc' },
    });
    res.json(shipments);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/shipments/:id', authenticateToken, async (req, res) => {
  try {
    const shipment = await prisma.shipment.findUnique({
      where: { id: String(req.params.id) },
      include: {
        originWarehouse: true,
        destinationWarehouse: true,
        createdBy: { select: { fullName: true } },
        items: { include: { product: true } },
        history: { include: { updatedBy: { select: { fullName: true } } }, orderBy: { timestamp: 'desc' } },
      },
    });
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found' });
      return;
    }
    res.json(shipment);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.post('/api/shipments', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const { destinationAddress, destinationWarehouseId, expectedDelivery, items } = req.body as {
      destinationAddress?: string;
      destinationWarehouseId?: string | null;
      expectedDelivery?: string;
      items?: { productId: string; quantity: number }[];
    };

    if (!destinationAddress?.trim() || !expectedDelivery) {
      res.status(400).json({ error: 'Destination address and expected delivery are required' });
      return;
    }
    if (destinationWarehouseId) {
      const warehouse = await prisma.warehouse.findUnique({ where: { id: destinationWarehouseId } });
      if (!warehouse) {
        res.status(400).json({ error: 'Destination warehouse does not exist' });
        return;
      }
    }

    const cleanItems = (items ?? [])
      .filter((item) => item.productId && Number(item.quantity) > 0)
      .map((item) => ({ productId: item.productId, quantity: Number(item.quantity) }));

    if (cleanItems.length) {
      const products = await prisma.product.findMany({
        where: { id: { in: cleanItems.map((i) => i.productId) } },
      });
      if (products.length !== cleanItems.length) {
        res.status(400).json({ error: 'One or more selected products do not exist' });
        return;
      }
    }

    const originWarehouse = await prisma.warehouse.findUnique({ where: { id: auth.warehouseId } });
    const destinationWarehouse = destinationWarehouseId
      ? await prisma.warehouse.findUnique({ where: { id: destinationWarehouseId } })
      : null;
    const plannedDistanceKm = haversineKm(
      originWarehouse ?? { latitude: null, longitude: null },
      destinationWarehouse ?? { latitude: null, longitude: null },
    );

    const year = new Date().getFullYear();
    const count = await prisma.shipment.count({
      where: { referenceNumber: { startsWith: `SHP-${year}-` } },
    });
    let sequence = count + 1;
    let referenceNumber = `SHP-${year}-${String(sequence).padStart(4, '0')}`;
    while (await prisma.shipment.findUnique({ where: { referenceNumber } })) {
      sequence += 1;
      referenceNumber = `SHP-${year}-${String(sequence).padStart(4, '0')}`;
    }

    const shipment = await prisma.$transaction(async (tx) => {
      const created = await tx.shipment.create({
        data: {
          referenceNumber,
          originWarehouseId: auth.warehouseId,
          destinationAddress: destinationAddress.trim(),
          destinationWarehouseId: destinationWarehouseId || null,
          status: ShipmentStatus.PENDING,
          expectedDelivery: new Date(expectedDelivery),
          createdById: auth.userId,
          plannedDistanceKm: plannedDistanceKm > 0 ? Math.round(plannedDistanceKm * 10) / 10 : null,
          progressPercent: 5,
          estimatedArrival: new Date(expectedDelivery),
          etaConfidence: EtaConfidence.LOW,
          items: { create: cleanItems },
          milestones: {
            create: { code: MilestoneCode.CREATED, createdById: auth.userId },
          },
          history: {
            create: {
              previousStatus: null,
              newStatus: ShipmentStatus.PENDING,
              updatedById: auth.userId,
              notes: 'Shipment registered.',
            },
          },
        },
        include: {
          items: { include: { product: true } },
          originWarehouse: true,
          destinationWarehouse: true,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: auth.userId,
          warehouseId: auth.warehouseId,
          actionType: ActivityType.SHIPMENT_CREATED,
          description: `Registered shipment ${referenceNumber} to ${destinationAddress.trim()}`,
        },
      });

      return created;
    });

    broadcast(
      'shipment-created',
      {
        id: shipment.id,
        referenceNumber: shipment.referenceNumber,
        status: shipment.status,
        originWarehouseId: shipment.originWarehouseId,
      },
      shipment.originWarehouseId,
    );

    res.status(201).json(shipment);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      res.status(400).json({ error: 'One or more referenced records do not exist' });
      return;
    }
    res.status(500).json({ error: message(error) });
  }
});

/** Current location, GPS trail, milestones and ETA for one shipment. */
app.get('/api/shipments/:id/tracking', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const shipment = await prisma.shipment.findUnique({
      where: { id: String(req.params.id) },
      include: trackingInclude,
    });
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found' });
      return;
    }
    if (!canViewShipment(auth, shipment)) {
      res.status(403).json({ error: 'Access denied: warehouse scope' });
      return;
    }
    res.json(serializeTracking(shipment));
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/** Accepts a GPS ping from a driver mobile view or an integrated device. */
app.post('/api/shipments/:id/location', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const {
      latitude,
      longitude,
      accuracyMeters,
      speedKph,
      heading,
      capturedAt,
      source,
    } = req.body as Record<string, unknown>;

    if (!isFiniteNumber(latitude) || !isFiniteNumber(longitude) ||
        latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude are required' });
      return;
    }
    if (accuracyMeters !== undefined && accuracyMeters !== null &&
        (!isFiniteNumber(accuracyMeters) || accuracyMeters < 0)) {
      res.status(400).json({ error: 'Accuracy must be a positive number' });
      return;
    }
    if (speedKph !== undefined && speedKph !== null &&
        (!isFiniteNumber(speedKph) || speedKph < 0 || speedKph > 300)) {
      res.status(400).json({ error: 'Speed must be between 0 and 300 kph' });
      return;
    }
    if (heading !== undefined && heading !== null &&
        (!isFiniteNumber(heading) || heading < 0 || heading > 360)) {
      res.status(400).json({ error: 'Heading must be between 0 and 360 degrees' });
      return;
    }

    const parsedDate = capturedAt ? new Date(String(capturedAt)) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      res.status(400).json({ error: 'Invalid capture time' });
      return;
    }

    const result = await recordTrackingPoint(String(req.params.id), auth, {
      latitude,
      longitude,
      accuracyMeters: accuracyMeters ?? null,
      speedKph: speedKph ?? null,
      heading: heading ?? null,
      capturedAt: parsedDate,
      source: source === 'SIMULATED' ? TrackingSource.SIMULATED : TrackingSource.DRIVER,
    });

    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.summary);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/** Demo helper: advances a shipment along its route without a real GPS device. */
app.post('/api/shipments/:id/tracking/simulate', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const shipment = await prisma.shipment.findUnique({
      where: { id: String(req.params.id) },
      include: {
        originWarehouse: true,
        destinationWarehouse: true,
        trackingPoints: { orderBy: { capturedAt: 'asc' } },
      },
    });
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found' });
      return;
    }
    if (auth.role !== Role.ADMIN && shipment.originWarehouseId !== auth.warehouseId) {
      res.status(403).json({ error: 'Access denied: warehouse scope' });
      return;
    }

    const origin = shipment.originWarehouse;
    const destination = shipment.destinationWarehouse;
    if (!origin.latitude || !origin.longitude || !destination?.latitude || !destination.longitude) {
      res.status(400).json({ error: 'Simulation needs warehouse coordinates' });
      return;
    }

    const latest = shipment.trackingPoints[shipment.trackingPoints.length - 1];
    const from = latest ?? { latitude: origin.latitude, longitude: origin.longitude };
    const remainingKm = haversineKm(from, destination);
    const fraction = remainingKm <= 0.5 ? 1 : Math.min(1, Math.max(2, remainingKm * 0.12) / remainingKm);

    const result = await recordTrackingPoint(shipment.id, auth, {
      latitude: from.latitude + (destination.latitude - from.latitude) * fraction,
      longitude: from.longitude + (destination.longitude - from.longitude) * fraction,
      speedKph: 65,
      accuracyMeters: 20,
      source: TrackingSource.SIMULATED,
    });

    res.status(result.status).json(result.status === 200 ? result.summary : { error: result.error });
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.patch('/api/shipments/:id/status', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const { status, notes } = req.body as { status?: ShipmentStatus; notes?: string };

    if (!status || !Object.values(ShipmentStatus).includes(status)) {
      res.status(400).json({ error: 'A valid shipment status is required' });
      return;
    }

    const shipment = await prisma.shipment.findUnique({ where: { id: String(req.params.id) } });
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found' });
      return;
    }

    const previousStatus = shipment.status;
    const actualDelivery =
      status === ShipmentStatus.DELIVERED
        ? (shipment.actualDelivery ?? new Date())
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.shipment.update({
        where: { id: String(req.params.id) },
        data: {
          status,
          actualDelivery,
          history: {
            create: {
              previousStatus,
              newStatus: status,
              updatedById: auth.userId,
              notes: notes?.trim() || `Status changed from ${previousStatus} to ${status}`,
            },
          },
        },
        include: {
          history: { include: { updatedBy: { select: { fullName: true } } }, orderBy: { timestamp: 'desc' } },
          items: { include: { product: true } },
          destinationWarehouse: true,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: auth.userId,
          warehouseId: shipment.originWarehouseId,
          actionType: ActivityType.SHIPMENT_UPDATED,
          description: `Updated ${shipment.referenceNumber}: ${previousStatus} → ${status}`,
        },
      });

      return result;
    });

    broadcast(
      'shipment-updated',
      {
        id: updated.id,
        referenceNumber: updated.referenceNumber,
        status: updated.status,
        originWarehouseId: updated.originWarehouseId,
      },
      updated.originWarehouseId,
    );

    const tracking = await refreshTracking(updated.id, auth.userId);
    if (tracking) {
      broadcast(
        'eta-updated',
        {
          shipmentId: updated.id,
          referenceNumber: updated.referenceNumber,
          progressPercent: tracking.snapshot.progressPercent,
          estimatedArrival: tracking.snapshot.estimatedArrival,
          originWarehouseId: updated.originWarehouseId,
        },
        updated.originWarehouseId,
      );
      tracking.createdCodes.forEach((code) =>
        broadcast(
          'shipment-milestone',
          { shipmentId: updated.id, code, originWarehouseId: updated.originWarehouseId },
          updated.originWarehouseId,
        ),
      );
    }

    res.json({ ...updated, tracking: tracking?.summary });
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/* -------------------------------------------------------------------------- */
/*  Inventory & products                                                       */
/* -------------------------------------------------------------------------- */

app.get('/api/inventory', authenticateToken, async (req, res) => {
  try {
    const scope = scopeFor(req);
    const { search } = req.query;
    const where: Prisma.InventoryStockWhereInput = { ...inventoryScope(scope) };

    if (typeof search === 'string' && search.trim()) {
      where.product = {
        OR: [
          { name: { contains: search.trim() } },
          { sku: { contains: search.trim() } },
          { category: { contains: search.trim() } },
        ],
      };
    }

    const inventory = await prisma.inventoryStock.findMany({
      where,
      include: { product: true, warehouse: true },
      orderBy: [{ product: { name: 'asc' } }, { warehouse: { name: 'asc' } }],
    });
    res.json(inventory);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/inventory/low-stock', authenticateToken, async (req, res) => {
  try {
    const scope = scopeFor(req);
    const inventory = await prisma.inventoryStock.findMany({
      where: inventoryScope(scope),
      include: { product: true, warehouse: true },
    });
    const lowStock = inventory
      .filter((item) => item.quantity <= item.product.reorderLevel)
      .map((item) => ({
        id: item.id,
        sku: item.product.sku,
        name: item.product.name,
        quantity: item.quantity,
        reorderLevel: item.product.reorderLevel,
        unit: item.product.unit,
        warehouseId: item.warehouseId,
        warehouse: item.warehouse.name,
      }))
      .sort((a, b) => a.quantity - b.quantity);
    res.json(lowStock);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/inventory/movements', authenticateToken, async (req, res) => {
  try {
    const scope = scopeFor(req);
    const { productId } = req.query;
    const where: Prisma.StockMovementWhereInput = {};
    if (scope) where.warehouseId = scope;
    if (typeof productId === 'string' && productId) where.productId = productId;

    const [movements, products, warehouses] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: { performedBy: { select: { fullName: true } } },
        orderBy: { timestamp: 'desc' },
        take: 300,
      }),
      prisma.product.findMany({ select: { id: true, sku: true, name: true } }),
      prisma.warehouse.findMany({ select: { id: true, name: true, code: true } }),
    ]);

    const productMap = new Map(products.map((p) => [p.id, p]));
    const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

    res.json(
      movements.map((m) => ({
        ...m,
        product: productMap.get(m.productId) ?? null,
        warehouse: warehouseMap.get(m.warehouseId) ?? null,
      })),
    );
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/products', authenticateToken, async (_req, res) => {
  try {
    const products = await prisma.product.findMany({ orderBy: { name: 'asc' } });
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.post('/api/products', authenticateToken, requireRole(Role.ADMIN, Role.MANAGER), async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const { sku, name, description, category, reorderLevel, unit } = req.body as {
      sku?: string;
      name?: string;
      description?: string;
      category?: string;
      reorderLevel?: number;
      unit?: string;
    };

    if (!sku?.trim() || !name?.trim() || !category?.trim()) {
      res.status(400).json({ error: 'SKU, name and category are required' });
      return;
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          description: description?.trim() || null,
          category: category.trim(),
          reorderLevel: Math.max(0, Number(reorderLevel) || 0),
          unit: unit?.trim() || 'units',
        },
      });

      const warehouses = await tx.warehouse.findMany();
      await tx.inventoryStock.createMany({
        data: warehouses.map((wh) => ({
          warehouseId: wh.id,
          productId: created.id,
          quantity: 0,
        })),
      });

      await tx.activityLog.create({
        data: {
          userId: auth.userId,
          warehouseId: auth.warehouseId,
          actionType: ActivityType.STOCK_ADDED,
          description: `Registered product ${created.sku} - ${created.name}`,
        },
      });

      return created;
    });

    res.status(201).json(product);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      res.status(409).json({ error: 'A product with that SKU already exists' });
      return;
    }
    res.status(500).json({ error: message(error) });
  }
});

app.patch('/api/inventory/:id', authenticateToken, async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const { quantityChange, type, reason } = req.body as {
      quantityChange?: number;
      type?: StockMovementType;
      reason?: string;
    };
    const change = Number(quantityChange);

    if (!type || !Object.values(StockMovementType).includes(type) || !Number.isFinite(change)) {
      res.status(400).json({ error: 'A valid movement type and quantity are required' });
      return;
    }
    if ((type === StockMovementType.IN || type === StockMovementType.OUT) && change <= 0) {
      res.status(400).json({ error: 'Quantity must be greater than zero' });
      return;
    }

    const stock = await prisma.inventoryStock.findUnique({
      where: { id: String(req.params.id) },
      include: { product: true },
    });
    if (!stock) {
      res.status(404).json({ error: 'Inventory record not found' });
      return;
    }
    if (auth.role !== Role.ADMIN && stock.warehouseId !== auth.warehouseId) {
      res.status(403).json({ error: 'Access denied: warehouse scope' });
      return;
    }

    const previousQuantity = stock.quantity;
    let newQuantity = previousQuantity;
    if (type === StockMovementType.IN) newQuantity = previousQuantity + change;
    else if (type === StockMovementType.OUT) newQuantity = Math.max(0, previousQuantity - change);
    else newQuantity = Math.max(0, Math.floor(change));

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.inventoryStock.update({
        where: { id: String(req.params.id) },
        data: { quantity: newQuantity },
        include: { product: true, warehouse: true },
      });

      await tx.stockMovement.create({
        data: {
          inventoryStockId: stock.id,
          warehouseId: stock.warehouseId,
          productId: stock.productId,
          type,
          quantity: Math.abs(newQuantity - previousQuantity),
          previousQuantity,
          newQuantity,
          reason: reason?.trim() || null,
          performedById: auth.userId,
        },
      });

      const actionType =
        type === StockMovementType.IN
          ? ActivityType.STOCK_ADDED
          : type === StockMovementType.OUT
            ? ActivityType.STOCK_REMOVED
            : ActivityType.STOCK_ADJUSTED;

      await tx.activityLog.create({
        data: {
          userId: auth.userId,
          warehouseId: stock.warehouseId,
          actionType,
          description: `${stock.product.sku}: ${previousQuantity} → ${newQuantity} (${type}${reason ? ` - ${reason}` : ''})`,
        },
      });

      return result;
    });

    broadcast(
      'stock-adjusted',
      {
        id: updated.id,
        productId: updated.productId,
        sku: updated.product.sku,
        quantity: updated.quantity,
        warehouseId: updated.warehouseId,
      },
      updated.warehouseId,
    );

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/* -------------------------------------------------------------------------- */
/*  Employees & permissions                                                    */
/* -------------------------------------------------------------------------- */

app.get('/api/employees', authenticateToken, requireRole(Role.ADMIN, Role.MANAGER), async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const where = auth.role === Role.ADMIN ? {} : { warehouseId: auth.warehouseId };
    const employees = await prisma.user.findMany({
      where,
      include: { warehouse: true },
      orderBy: { fullName: 'asc' },
    });
    res.json(
      employees.map((employee) => {
        const { passwordHash: _hash, ...safe } = employee;
        return safe;
      }),
    );
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/employees/activity', authenticateToken, requireRole(Role.ADMIN, Role.MANAGER), async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const scope = scopeFor(req);
    const logs = await prisma.activityLog.findMany({
      where: scope ? { warehouseId: scope } : {},
      include: { user: { select: { fullName: true, role: true } } },
      orderBy: { timestamp: 'desc' },
      take: 500,
    });

    const summary = new Map<string, {
      userId: string;
      name: string;
      role: Role;
      actions: number;
      lastActive: Date;
    }>();

    logs.forEach((log) => {
      const entry = summary.get(log.userId) ?? {
        userId: log.userId,
        name: log.user.fullName,
        role: log.user.role,
        actions: 0,
        lastActive: log.timestamp,
      };
      entry.actions += 1;
      summary.set(log.userId, entry);
    });

    res.json(Array.from(summary.values()).sort((a, b) => b.actions - a.actions));
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.post('/api/employees', authenticateToken, requireRole(Role.ADMIN), async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const { fullName, email, password, role, warehouseId } = req.body as {
      fullName?: string;
      email?: string;
      password?: string;
      role?: Role;
      warehouseId?: string;
    };

    if (!fullName?.trim() || !email?.trim() || !warehouseId || !role) {
      res.status(400).json({ error: 'Name, email, role and warehouse are required' });
      return;
    }
    if (!Object.values(Role).includes(role)) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }

    const passwordHash = await bcrypt.hash(password?.trim() || 'password123', 10);
    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          passwordHash,
          role,
          warehouseId,
        },
        include: { warehouse: true },
      });
      await tx.activityLog.create({
        data: {
          userId: auth.userId,
          warehouseId,
          actionType: ActivityType.USER_CREATED,
          description: `Created ${role} account for ${created.fullName}`,
        },
      });
      return created;
    });

    const { passwordHash: _hash, ...safe } = employee;
    res.status(201).json(safe);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      res.status(409).json({ error: 'An account with that email already exists' });
      return;
    }
    res.status(500).json({ error: message(error) });
  }
});

app.patch('/api/employees/:id', authenticateToken, requireRole(Role.ADMIN), async (req, res) => {
  try {
    const auth = (req as AuthRequest).user!;
    const { fullName, role, warehouseId } = req.body as {
      fullName?: string;
      role?: Role;
      warehouseId?: string;
    };

    if (role && !Object.values(Role).includes(role)) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }

    const employee = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: String(req.params.id) },
        data: {
          ...(fullName ? { fullName: fullName.trim() } : {}),
          ...(role ? { role } : {}),
          ...(warehouseId ? { warehouseId } : {}),
        },
        include: { warehouse: true },
      });
      await tx.activityLog.create({
        data: {
          userId: auth.userId,
          warehouseId: auth.warehouseId,
          actionType: ActivityType.USER_CREATED,
          description: `Updated access for ${updated.fullName} (${updated.role})`,
        },
      });
      return updated;
    });

    const { passwordHash: _hash, ...safe } = employee;
    res.json(safe);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

/* -------------------------------------------------------------------------- */
/*  Reporting (management only)                                                */
/* -------------------------------------------------------------------------- */

app.get('/api/reports/summary', authenticateToken, requireRole(Role.ADMIN, Role.MANAGER), async (req, res) => {
  try {
    const scope = scopeFor(req);
    const period = req.query.period === 'monthly' ? 'monthly' : 'daily';
    const shipmentWhere = shipmentScope(scope);

    const [allShipments, inventory, activityLogs] = await Promise.all([
      prisma.shipment.findMany({
        where: shipmentWhere,
        include: { originWarehouse: true, destinationWarehouse: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.inventoryStock.findMany({
        where: inventoryScope(scope),
        include: { product: true, warehouse: true },
      }),
      prisma.activityLog.findMany({
        where: scope ? { warehouseId: scope } : {},
        include: { user: true, warehouse: true },
        orderBy: { timestamp: 'desc' },
        take: 25,
      }),
    ]);

    const statusBreakdown = Object.values(ShipmentStatus).map((status) => ({
      status,
      count: allShipments.filter((s) => s.status === status).length,
    }));

    const delivered = allShipments.filter((s) => s.status === ShipmentStatus.DELIVERED);
    const onTime = delivered.filter(
      (s) => s.actualDelivery && s.actualDelivery <= s.expectedDelivery,
    ).length;

    res.json({
      period,
      shipmentStats: {
        totalShipments: allShipments.length,
        delivered: delivered.length,
        delayed: allShipments.filter((s) => s.status === ShipmentStatus.DELAYED).length,
        inTransit: allShipments.filter((s) => s.status === ShipmentStatus.IN_TRANSIT).length,
        pending: allShipments.filter((s) => s.status === ShipmentStatus.PENDING).length,
        onTimeRate: delivered.length ? Math.round((onTime / delivered.length) * 100) : 0,
      },
      statusBreakdown,
      trend: buildTrend(
        allShipments.map((s) => s.createdAt),
        period,
      ),
      inventoryItemsCount: inventory.length,
      totalInventoryUnits: inventory.reduce((sum, item) => sum + item.quantity, 0),
      lowStockCount: inventory.filter((item) => item.quantity <= item.product.reorderLevel).length,
      activityLogs,
    });
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/reports/inventory-movement', authenticateToken, requireRole(Role.ADMIN, Role.MANAGER), async (req, res) => {
  try {
    const scope = scopeFor(req);
    const movements = await prisma.stockMovement.findMany({
      where: scope ? { warehouseId: scope } : {},
      include: { performedBy: { select: { fullName: true } } },
      orderBy: { timestamp: 'desc' },
      take: 300,
    });
    const products = await prisma.product.findMany({ select: { id: true, sku: true, name: true } });
    const warehouses = await prisma.warehouse.findMany({ select: { id: true, name: true, code: true } });
    const productMap = new Map(products.map((p) => [p.id, p]));
    const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

    const enriched = movements.map((m) => ({
      ...m,
      product: productMap.get(m.productId) ?? null,
      warehouse: warehouseMap.get(m.warehouseId) ?? null,
    }));

    const byProduct = new Map<string, { sku: string; name: string; received: number; issued: number }>();
    enriched.forEach((m) => {
      const key = m.productId;
      const entry = byProduct.get(key) ?? {
        sku: m.product?.sku ?? '—',
        name: m.product?.name ?? 'Unknown product',
        received: 0,
        issued: 0,
      };
      if (m.type === StockMovementType.IN || m.type === StockMovementType.SET) entry.received += m.quantity;
      else entry.issued += m.quantity;
      byProduct.set(key, entry);
    });

    res.json({
      summary: Array.from(byProduct.values()).sort((a, b) => b.received + b.issued - (a.received + a.issued)),
      movements: enriched,
    });
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/reports/delayed-shipments', authenticateToken, requireRole(Role.ADMIN, Role.MANAGER), async (req, res) => {
  try {
    const scope = scopeFor(req);
    const shipments = await prisma.shipment.findMany({
      where: { ...shipmentScope(scope), status: ShipmentStatus.DELAYED },
      include: {
        originWarehouse: true,
        destinationWarehouse: true,
        createdBy: { select: { fullName: true } },
      },
      orderBy: { expectedDelivery: 'asc' },
    });
    res.json(shipments.map((s) => ({
      ...s,
      daysOverdue: Math.max(
        0,
        Math.floor((Date.now() - s.expectedDelivery.getTime()) / (24 * 60 * 60 * 1000)),
      ),
    })));
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.get('/api/reports/warehouse-performance', authenticateToken, requireRole(Role.ADMIN, Role.MANAGER), async (req, res) => {
  try {
    const scope = scopeFor(req);
    const [warehouses, shipments] = await Promise.all([
      prisma.warehouse.findMany({ orderBy: { name: 'asc' } }),
      prisma.shipment.findMany({
        where: shipmentScope(scope),
        include: { originWarehouse: true },
      }),
    ]);

    const performance = warehouses
      .filter((wh) => !scope || wh.id === scope)
      .map((wh) => {
        const rows = shipments.filter((s) => s.originWarehouseId === wh.id);
        const delivered = rows.filter((s) => s.status === ShipmentStatus.DELIVERED);
        const onTime = delivered.filter(
          (s) => s.actualDelivery && s.actualDelivery <= s.expectedDelivery,
        ).length;
        return {
          id: wh.id,
          name: wh.name,
          code: wh.code,
          location: wh.location,
          total: rows.length,
          delivered: delivered.length,
          pending: rows.filter((s) => s.status === ShipmentStatus.PENDING).length,
          delayed: rows.filter((s) => s.status === ShipmentStatus.DELAYED).length,
          onTimeRate: delivered.length ? Math.round((onTime / delivered.length) * 100) : 0,
        };
      });

    res.json(performance);
  } catch (error) {
    res.status(500).json({ error: message(error) });
  }
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (error.message.startsWith('Origin ')) {
    res.status(403).json({ error: 'Origin not allowed by CORS' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Unexpected server error' });
});

/* Exported for API integration tests; importing this module does not open a port. */
export { app, prisma };

/* Only auto-start when executed directly (`node dist/src/index.js`). */
if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log(`🚀 Logistics API server running on port ${PORT}`);
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.error(
        `❌ Port ${PORT} is already in use. Stop the existing process or change PORT in server/.env.`,
      );
      process.exit(1);
    }
    throw error;
  });
}
