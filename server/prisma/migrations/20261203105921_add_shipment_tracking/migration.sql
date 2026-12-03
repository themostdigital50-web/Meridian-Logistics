-- AlterTable
ALTER TABLE "Warehouse" ADD COLUMN "latitude" REAL;
ALTER TABLE "Warehouse" ADD COLUMN "longitude" REAL;

-- CreateTable
CREATE TABLE "ShipmentTrackingPoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shipmentId" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "accuracyMeters" REAL,
    "speedKph" REAL,
    "heading" REAL,
    "source" TEXT NOT NULL DEFAULT 'DRIVER',
    "capturedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ShipmentTrackingPoint_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ShipmentMilestone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shipmentId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "latitude" REAL,
    "longitude" REAL,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ShipmentMilestone_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ShipmentMilestone_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Shipment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "originWarehouseId" TEXT NOT NULL,
    "destinationAddress" TEXT NOT NULL,
    "destinationWarehouseId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expectedDelivery" DATETIME NOT NULL,
    "actualDelivery" DATETIME,
    "createdById" TEXT NOT NULL,
    "plannedDistanceKm" REAL,
    "travelledKm" REAL NOT NULL DEFAULT 0,
    "progressPercent" INTEGER NOT NULL DEFAULT 0,
    "lastLatitude" REAL,
    "lastLongitude" REAL,
    "lastLocationAt" DATETIME,
    "estimatedArrival" DATETIME,
    "etaConfidence" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Shipment_originWarehouseId_fkey" FOREIGN KEY ("originWarehouseId") REFERENCES "Warehouse" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Shipment_destinationWarehouseId_fkey" FOREIGN KEY ("destinationWarehouseId") REFERENCES "Warehouse" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Shipment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Shipment" ("actualDelivery", "createdAt", "createdById", "destinationAddress", "destinationWarehouseId", "expectedDelivery", "id", "originWarehouseId", "referenceNumber", "status", "updatedAt") SELECT "actualDelivery", "createdAt", "createdById", "destinationAddress", "destinationWarehouseId", "expectedDelivery", "id", "originWarehouseId", "referenceNumber", "status", "updatedAt" FROM "Shipment";
DROP TABLE "Shipment";
ALTER TABLE "new_Shipment" RENAME TO "Shipment";
CREATE UNIQUE INDEX "Shipment_referenceNumber_key" ON "Shipment"("referenceNumber");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ShipmentTrackingPoint_shipmentId_capturedAt_idx" ON "ShipmentTrackingPoint"("shipmentId", "capturedAt");

-- CreateIndex
CREATE INDEX "ShipmentMilestone_shipmentId_occurredAt_idx" ON "ShipmentMilestone"("shipmentId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "ShipmentMilestone_shipmentId_code_key" ON "ShipmentMilestone"("shipmentId", "code");
