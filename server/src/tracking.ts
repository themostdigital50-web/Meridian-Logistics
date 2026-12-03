import {
  EtaConfidence,
  MilestoneCode,
  ShipmentStatus,
  type TrackingSource,
} from '@prisma/client';

export const GEOFENCE_KM = 1.5;
const DEFAULT_SPEED_KPH = 45;
const MAX_SPEED_KPH = 160;

export interface Coordinates {
  latitude: number | null;
  longitude: number | null;
}

export interface TrackingPointLike {
  latitude: number;
  longitude: number;
  speedKph?: number | null;
  capturedAt: Date;
  source?: TrackingSource;
}

export interface SnapshotShipment {
  status: ShipmentStatus;
  expectedDelivery: Date;
  actualDelivery?: Date | null;
  plannedDistanceKm?: number | null;
}

export interface TrackingSnapshot {
  travelledKm: number;
  progressPercent: number;
  estimatedArrival: Date | null;
  etaConfidence: EtaConfidence | null;
}

export const haversineKm = (
  from: Coordinates,
  to: Coordinates,
): number => {
  if (
    from.latitude === null || from.longitude === null ||
    to.latitude === null || to.longitude === null
  ) return 0;

  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRadians(to.latitude - from.latitude);
  const dLng = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const statusProgress = (status: ShipmentStatus): number => {
  switch (status) {
    case ShipmentStatus.DELIVERED:
      return 100;
    case ShipmentStatus.IN_TRANSIT:
    case ShipmentStatus.DELAYED:
      return 55;
    case ShipmentStatus.PENDING:
      return 5;
    case ShipmentStatus.CANCELLED:
      return 0;
  }
};

export const calculateTravelledKm = (points: TrackingPointLike[]): number => {
  if (points.length < 2) return 0;
  const ordered = [...points].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  return ordered.slice(1).reduce((total, point, index) => {
    return total + haversineKm(ordered[index], point);
  }, 0);
};

const averageSpeed = (points: TrackingPointLike[]): number | null => {
  const recent = [...points]
    .sort((a, b) => b.capturedAt.getTime() - a.capturedAt.getTime())
    .slice(0, 5);
  const reported = recent
    .map((point) => Number(point.speedKph))
    .filter((speed) => Number.isFinite(speed) && speed > 0 && speed <= MAX_SPEED_KPH);
  if (reported.length) {
    return reported.reduce((sum, speed) => sum + speed, 0) / reported.length;
  }

  if (recent.length < 2) return null;
  const elapsedHours =
    (recent[0].capturedAt.getTime() - recent[recent.length - 1].capturedAt.getTime()) /
    3_600_000;
  if (elapsedHours <= 0) return null;
  const recentKm = calculateTravelledKm([...recent].reverse());
  return clamp(recentKm / elapsedHours, 1, MAX_SPEED_KPH);
};

/** Calculates progress, ETA and confidence from the latest GPS trail. */
export const calculateTrackingSnapshot = ({
  shipment,
  origin,
  destination,
  points,
  now = new Date(),
}: {
  shipment: SnapshotShipment;
  origin: Coordinates;
  destination: Coordinates;
  points: TrackingPointLike[];
  now?: Date;
}): TrackingSnapshot => {
  const plannedDistanceKm =
    shipment.plannedDistanceKm && shipment.plannedDistanceKm > 0
      ? shipment.plannedDistanceKm
      : haversineKm(origin, destination);

  const travelledKm = calculateTravelledKm(points);
  const travelProgress =
    plannedDistanceKm > 0 ? clamp((travelledKm / plannedDistanceKm) * 100, 0, 100) : 0;
  const progressPercent = Math.round(
    shipment.status === ShipmentStatus.PENDING && travelProgress === 0
      ? statusProgress(shipment.status)
      : plannedDistanceKm > 0
        ? travelProgress
        : statusProgress(shipment.status),
  );

  if (shipment.status === ShipmentStatus.CANCELLED) {
    return {
      travelledKm,
      progressPercent: 0,
      estimatedArrival: null,
      etaConfidence: null,
    };
  }

  const actualArrival = shipment.status === ShipmentStatus.DELIVERED ? shipment.actualDelivery ?? now : null;
  if (actualArrival) {
    return {
      travelledKm,
      progressPercent: 100,
      estimatedArrival: actualArrival,
      etaConfidence: EtaConfidence.HIGH,
    };
  }

  const remainingKm = Math.max(0, plannedDistanceKm * (1 - progressPercent / 100));
  const plannedRemainingMs = Math.max(0, shipment.expectedDelivery.getTime() - now.getTime());
  const speed = averageSpeed(points) ?? DEFAULT_SPEED_KPH;
  const speedEtaMs = remainingKm > 0 ? (remainingKm / speed) * 3_600_000 : 0;
  const estimatedMs = plannedRemainingMs > 0
    ? speedEtaMs * 0.65 + plannedRemainingMs * 0.35
    : speedEtaMs;

  const latestPoint = [...points].sort(
    (a, b) => b.capturedAt.getTime() - a.capturedAt.getTime(),
  )[0];
  const fresh =
    latestPoint && now.getTime() - latestPoint.capturedAt.getTime() <= 10 * 60 * 1000;
  const hasSpeedSamples = points.some(
    (point) => Number(point.speedKph) > 0 && Number(point.speedKph) <= MAX_SPEED_KPH,
  );

  const etaConfidence = fresh && plannedDistanceKm > 0 && hasSpeedSamples
    ? EtaConfidence.HIGH
    : fresh || hasSpeedSamples
      ? EtaConfidence.MEDIUM
      : EtaConfidence.LOW;

  return {
    travelledKm: Math.round(travelledKm * 10) / 10,
    progressPercent,
    estimatedArrival: new Date(
      now.getTime() + Math.min(estimatedMs, 30 * 24 * 3_600_000),
    ),
    etaConfidence,
  };
};

/** Milestones inferred from status changes and GPS geofences. */
export const deriveMilestones = ({
  status,
  origin,
  destination,
  point,
  existing,
}: {
  status: ShipmentStatus;
  origin: Coordinates;
  destination: Coordinates;
  point: Coordinates;
  existing: MilestoneCode[];
}): MilestoneCode[] => {
  const result = new Set<MilestoneCode>(existing);
  const add = (code: MilestoneCode) => result.add(code);
  const nearOrigin = haversineKm(origin, point) <= GEOFENCE_KM;
  const nearDestination = haversineKm(destination, point) <= GEOFENCE_KM;

  if (status !== ShipmentStatus.PENDING && status !== ShipmentStatus.CANCELLED) {
    add(MilestoneCode.PICKED_UP);
  }
  if (status === ShipmentStatus.DELAYED) add(MilestoneCode.DELAYED);
  if (status === ShipmentStatus.DELIVERED) add(MilestoneCode.DELIVERED);

  if (nearOrigin) add(MilestoneCode.PICKED_UP);
  if (result.has(MilestoneCode.PICKED_UP) && !nearOrigin) add(MilestoneCode.DEPARTED_ORIGIN);
  if (nearDestination) add(MilestoneCode.ARRIVED_DESTINATION);

  if (status === ShipmentStatus.DELIVERED) {
    add(MilestoneCode.ARRIVED_DESTINATION);
    add(MilestoneCode.DELIVERED);
  }

  return [...result];
};
