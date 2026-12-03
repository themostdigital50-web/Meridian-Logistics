import { describe, expect, it } from 'vitest';
import { buildProgressSteps, currentStepLabel, formatRelativeTime } from './tracking';

describe('tracking helpers', () => {
  it('builds progress steps from milestones and status', () => {
    const steps = buildProgressSteps(
      'IN_TRANSIT',
      ['CREATED', 'PICKED_UP', 'DEPARTED_ORIGIN'],
      42,
    );

    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'done', 'current', 'upcoming']);
    expect(currentStepLabel(steps)).toBe('Arrived');
  });

  it('marks every step complete for a delivered shipment', () => {
    const steps = buildProgressSteps(
      'DELIVERED',
      ['CREATED', 'PICKED_UP', 'DEPARTED_ORIGIN', 'ARRIVED_DESTINATION', 'DELIVERED'],
      100,
    );

    expect(steps.every((step) => step.state === 'done')).toBe(true);
    expect(currentStepLabel(steps)).toBe('Delivered');
  });

  it('formats relative location ages', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    expect(formatRelativeTime(null, now)).toBe('No location yet');
    expect(formatRelativeTime('2026-12-03T11:59:55.000Z', now)).toBe('Just now');
    expect(formatRelativeTime('2026-12-03T11:58:00.000Z', now)).toBe('2m ago');
  });
});
