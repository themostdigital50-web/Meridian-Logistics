export type Role = 'ADMIN' | 'MANAGER' | 'EMPLOYEE';

export type ShipmentStatus =
  | 'PENDING'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'DELAYED'
  | 'CANCELLED';

export type StockMovementType = 'IN' | 'OUT' | 'SET';

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  warehouseId: string;
  warehouse: Warehouse;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  location: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  category: string;
  reorderLevel: number;
  unit: string;
  createdAt?: string;
}

export interface InventoryStock {
  id: string;
  warehouseId: string;
  warehouse: Warehouse;
  productId: string;
  product: Product;
  quantity: number;
  updatedAt: string;
}

export interface ShipmentItem {
  id: string;
  productId: string;
  product: Product;
  quantity: number;
}

export interface ShipmentHistory {
  id: string;
  previousStatus?: ShipmentStatus | null;
  newStatus: ShipmentStatus;
  updatedBy: { fullName: string };
  notes?: string | null;
  timestamp: string;
}

export interface Shipment {
  id: string;
  referenceNumber: string;
  originWarehouseId: string;
  originWarehouse: Warehouse;
  destinationAddress: string;
  destinationWarehouseId?: string | null;
  destinationWarehouse?: Warehouse | null;
  status: ShipmentStatus;
  expectedDelivery: string;
  actualDelivery?: string | null;
  createdBy: { fullName: string };
  createdAt: string;
  items: ShipmentItem[];
  history: ShipmentHistory[];
  progressPercent?: number;
  estimatedArrival?: string | null;
  etaConfidence?: EtaConfidence | null;
  tracking?: ShipmentTracking | null;
}

export type EtaConfidence = 'HIGH' | 'MEDIUM' | 'LOW';
export type MilestoneCode =
  | 'CREATED'
  | 'PICKED_UP'
  | 'DEPARTED_ORIGIN'
  | 'CHECKPOINT'
  | 'ARRIVED_DESTINATION'
  | 'DELIVERED'
  | 'DELAYED';
export type TrackingSource = 'DRIVER' | 'SIMULATED' | 'DEVICE' | 'IMPORT';

export interface TrackingPoint {
  id: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  speedKph?: number | null;
  heading?: number | null;
  source: TrackingSource;
  capturedAt: string;
}

export interface ShipmentMilestone {
  id: string;
  code: MilestoneCode;
  occurredAt: string;
  latitude?: number | null;
  longitude?: number | null;
  note?: string | null;
}

export interface ShipmentTracking {
  shipmentId: string;
  referenceNumber: string;
  status: ShipmentStatus;
  progressPercent: number;
  travelledKm: number;
  plannedDistanceKm: number | null;
  estimatedArrival: string | null;
  etaConfidence: EtaConfidence | null;
  lastLocationAt: string | null;
  origin: { name: string; code: string; latitude: number | null; longitude: number | null };
  destination: {
    name: string | null;
    code: string | null;
    address: string;
    latitude: number | null;
    longitude: number | null;
  };
  latestPoint: TrackingPoint | null;
  trail: TrackingPoint[];
  milestones: ShipmentMilestone[];
}

export interface ActivityLog {
  id: string;
  user: { fullName: string; role?: Role };
  warehouse: { name: string };
  actionType: string;
  description: string;
  timestamp: string;
}

export interface LowStockItem {
  id: string;
  sku: string;
  name: string;
  quantity: number;
  reorderLevel: number;
  unit: string;
  warehouseId?: string;
  warehouse: string;
}

export interface EmployeeActivity {
  userId: string;
  name: string;
  role: Role;
  actions: number;
  lastActive: string;
}

export interface WarehouseActivity {
  id: string;
  name: string;
  code: string;
  total: number;
  delivered: number;
  delayed: number;
}

export interface TrendPoint {
  label: string;
  count: number;
}

export interface DashboardData {
  metrics: {
    totalShipments: number;
    incomingShipments: number;
    outgoingShipments: number;
    pendingShipments: number;
    inTransitShipments: number;
    delayedShipments: number;
    completedShipments: number;
    totalInventoryCount: number;
    lowStockCount: number;
    onTimeRate: number;
  };
  lowStockItems: LowStockItem[];
  delayedShipmentsList: Shipment[];
  activityLogs: ActivityLog[];
  employeeActivity: EmployeeActivity[];
  warehouseActivity: WarehouseActivity[];
  shipmentTrend: TrendPoint[];
}

export interface StockMovement {
  id: string;
  inventoryStockId: string;
  warehouseId: string;
  productId: string;
  type: StockMovementType;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string | null;
  performedById: string;
  performedBy: { fullName: string };
  timestamp: string;
  product: Pick<Product, 'id' | 'sku' | 'name'> | null;
  warehouse: Pick<Warehouse, 'id' | 'name' | 'code'> | null;
}

export interface Employee extends User {
  createdAt: string;
  updatedAt?: string;
}

export interface ReportSummary {
  period: 'daily' | 'monthly';
  shipmentStats: {
    totalShipments: number;
    delivered: number;
    delayed: number;
    inTransit: number;
    pending: number;
    onTimeRate: number;
  };
  statusBreakdown: { status: ShipmentStatus; count: number }[];
  trend: TrendPoint[];
  inventoryItemsCount: number;
  totalInventoryUnits: number;
  lowStockCount: number;
  activityLogs: ActivityLog[];
}

export interface InventoryMovementSummary {
  sku: string;
  name: string;
  received: number;
  issued: number;
}

export interface InventoryMovementReport {
  summary: InventoryMovementSummary[];
  movements: StockMovement[];
}

export interface DelayedReportItem {
  id: string;
  referenceNumber: string;
  destinationAddress: string;
  status: ShipmentStatus;
  expectedDelivery: string;
  originWarehouse: Warehouse;
  destinationWarehouse: Warehouse | null;
  createdBy: { fullName: string };
  daysOverdue: number;
}

export interface WarehousePerformance {
  id: string;
  name: string;
  code: string;
  location: string;
  total: number;
  delivered: number;
  pending: number;
  delayed: number;
  onTimeRate: number;
}
