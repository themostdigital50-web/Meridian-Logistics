import { useEffect, useRef } from 'react';
import { getToken } from './api';

export type LiveEventType =
  | 'shipment-created'
  | 'shipment-updated'
  | 'stock-adjusted'
  | 'shipment-location'
  | 'shipment-milestone'
  | 'eta-updated';

type LiveEventHandler = (type: LiveEventType, payload: Record<string, unknown>) => void;

const EVENTS: LiveEventType[] = [
  'shipment-created',
  'shipment-updated',
  'stock-adjusted',
  'shipment-location',
  'shipment-milestone',
  'eta-updated',
];
const DEBOUNCE_MS = 400;

const clearTimers = (timers: Map<LiveEventType, ReturnType<typeof setTimeout>>): void => {
  timers.forEach((timer) => clearTimeout(timer));
  timers.clear();
};

/**
 * Opens a single Server-Sent Events connection while a session is active.
 * EventSource reconnects automatically if the API restarts.
 * Bursts of the same event type are coalesced into one callback per debounce window.
 */
export function useLiveEvents(enabled: boolean, onEvent: LiveEventHandler): void {
  const handlerRef = useRef(onEvent);

  useEffect(() => {
    handlerRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled) return;

    const token = getToken();
    if (!token) return;

    const source = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
    const timers = new Map<LiveEventType, ReturnType<typeof setTimeout>>();
    const pending = new Map<LiveEventType, Record<string, unknown>>();

    const listener = (event: Event) => {
      const message = event as MessageEvent<string>;
      const type = message.type as LiveEventType;

      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(message.data) as Record<string, unknown>;
      } catch {
        // Ignore malformed frames; the connection itself stays open.
      }

      pending.set(type, payload);
      if (timers.has(type)) return;

      timers.set(
        type,
        setTimeout(() => {
          timers.delete(type);
          const latest = pending.get(type) ?? {};
          pending.delete(type);
          handlerRef.current(type, latest);
        }, DEBOUNCE_MS),
      );
    };

    EVENTS.forEach((type) => source.addEventListener(type, listener));

    return () => {
      source.close();
      clearTimers(timers);
      pending.clear();
    };
  }, [enabled]);
}
