import {
  EtaConfidence,
  MilestoneCode,
  ShipmentStatus,
  TrackingSource,
} from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  calculateTrackingSnapshot,
  deriveMilestones,
  haversineKm,
} from '../src/tracking';

const jnb = { latitude: -26.1367, longitude: 28.2411 };
const cpt = { latitude: -33.9249, longitude: 18.4241 };
const now = new Date('2026-12-03T12:00:00.000Z');

describe('tracking calculations', () => {
  it('calculates distance between warehouses', () => {
    expect(haversineKm(jnb, cpt)).toBeGreaterThan(1200);
    expect(haversineKm(jnb, { latitude: null, longitude: null })).toBe(0);
  });

  it('derives progress and ETA from GPS points', () => {
    const snapshot = calculateTrackingSnapshot({
      shipment: {
        status: ShipmentStatus.IN_TRANSIT,
        expectedDelivery: new Date(now.getTime() + 8 * 3_600_000),
        plannedDistanceKm: 1000,
      },
      origin: jnb,
      destination: cpt,
      now,
      points: [
        { ...jnb, capturedAt: new Date(now.getTime() - 3_600_000), speedKph: 50 },
        { latitude: -27, longitude: 27, capturedAt: now, speedKph: 60, source: TrackingSource.SIMULATED },
      ],
    });

    expect(snapshot.travelledKm).toBeGreaterThan(0);
    expect(snapshot.progressPercent).toBeGreaterThan(0);
    expect(snapshot.estimatedArrival).toBeInstanceOf(Date);
    expect(snapshot.etaConfidence).toBe(EtaConfidence.HIGH);
  });

  it('uses status-based progress when there is no route distance', () => {
    const snapshot = calculateTrackingSnapshot({
      shipment: {
        status: ShipmentStatus.IN_TRANSIT,
        expectedDelivery: new Date(now.getTime() + 3_600_000),
        plannedDistanceKm: null,
      },
      origin: jnb,
      destination: { latitude: null, longitude: null },
      points: [],
      now,
    });

    expect(snapshot.progressPercent).toBe(55);
    expect(snapshot.travelledKm).toBe(0);
    expect(snapshot.etaConfidence).toBe(EtaConfidence.LOW);
  });

  it('derives milestones from status and geofences', () => {
    const codes = deriveMilestones({
      status: ShipmentStatus.IN_TRANSIT,
      origin: jnb,
      destination: cpt,
      point: { latitude: -27, longitude: 27 },
      existing: [MilestoneCode.CREATED],
    });

    expect(codes).toContain(MilestoneCode.CREATED);
    expect(codes).toContain(MilestoneCode.PICKED_UP);
    expect(codes).toContain(MilestoneCode.DEPARTED_ORIGIN);
    expect(codes).not.toContain(MilestoneCode.ARRIVED_DESTINATION);
  });
});
