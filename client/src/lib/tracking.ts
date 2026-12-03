import { formatDateTime } from './api';
import type { EtaConfidence, MilestoneCode, ShipmentStatus } from '../types';

export interface ProgressStep {
  code: MilestoneCode | 'IN_PROGRESS';
  label: string;
  state: 'done' | 'current' | 'upcoming';
}

export const MILESTONE_LABELS: Record<MilestoneCode, string> = {
  CREATED: 'Registered',
  PICKED_UP: 'Picked up',
  DEPARTED_ORIGIN: 'Left origin',
  CHECKPOINT: 'Checkpoint',
  ARRIVED_DESTINATION: 'Arrived at destination',
  DELIVERED: 'Delivered',
  DELAYED: 'Delayed',
};

export const formatEta = (value: string | null, confidence: EtaConfidence | null): string => {
  if (!value) return 'ETA unavailable';
  const label = confidence ? confidence.toLowerCase() : 'estimated';
  return `${formatDateTime(value)} · ${label} confidence`;
};

export const formatRelativeTime = (value: string | null, now: Date = new Date()): string => {
  if (!value) return 'No location yet';
  const seconds = Math.max(0, Math.round((now.getTime() - new Date(value).getTime()) / 1000));
  if (seconds < 10) return 'Just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};

const STEP_DEFINITIONS: { code: MilestoneCode; label: string }[] = [
  { code: 'CREATED', label: 'Registered' },
  { code: 'PICKED_UP', label: 'Picked up' },
  { code: 'DEPARTED_ORIGIN', label: 'On the road' },
  { code: 'ARRIVED_DESTINATION', label: 'Arrived' },
  { code: 'DELIVERED', label: 'Delivered' },
];

/** Turns milestones + status into a simple, readable progress timeline. */
export const buildProgressSteps = (
  status: ShipmentStatus,
  milestones: MilestoneCode[],
  progressPercent: number,
): ProgressStep[] => {
  if (status === 'CANCELLED') {
    return [{ code: 'CREATED', label: 'Cancelled', state: 'current' }];
  }

  const completed = new Set(milestones);
  if (status === 'IN_TRANSIT' || status === 'DELAYED' || status === 'DELIVERED') {
    completed.add('PICKED_UP');
  }
  if (status === 'DELIVERED') {
    completed.add('ARRIVED_DESTINATION');
    completed.add('DELIVERED');
  }

  let currentIndex = -1;
  const steps = STEP_DEFINITIONS.map((step, index): ProgressStep => {
    if (completed.has(step.code)) {
      currentIndex = index;
      return { ...step, state: 'done' };
    }
    return { ...step, state: 'upcoming' };
  });

  if (status === 'DELIVERED') return steps;

  const nextIndex = steps.findIndex((step) => step.state === 'upcoming');
  const inProgressIndex = progressPercent >= 90 || currentIndex >= 3
    ? nextIndex
    : status === 'IN_TRANSIT' || status === 'DELAYED'
      ? Math.max(1, nextIndex)
      : nextIndex;

  if (inProgressIndex >= 0 && inProgressIndex < steps.length) {
    steps[inProgressIndex] = { ...steps[inProgressIndex], state: 'current' };
  }
  return steps;
};

export const currentStepLabel = (steps: ProgressStep[]): string =>
  steps.find((step) => step.state === 'current')?.label ??
  steps.filter((step) => step.state === 'done').at(-1)?.label ??
  'Awaiting pickup';
