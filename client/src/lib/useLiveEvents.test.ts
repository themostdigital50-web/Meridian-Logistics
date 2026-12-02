import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveEvents, type LiveEventType } from './useLiveEvents';

type Listener = (event: Event) => void;

class FakeEventSource {
  static instances: FakeEventSource[] = [];

  readonly url: string;
  readonly listeners = new Map<string, Set<Listener>>();
  closed = false;

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener): void {
    const listeners = this.listeners.get(type) ?? new Set<Listener>();
    listeners.add(listener as Listener);
    this.listeners.set(type, listeners);
  }

  close(): void {
    this.closed = true;
  }

  emit(type: LiveEventType | string, data: unknown): void {
    const event = { type, data: typeof data === 'string' ? data : JSON.stringify(data) } as unknown as Event;
    this.listeners.get(type)?.forEach((listener) => listener(event));
  }
}

describe('useLiveEvents', () => {
  beforeEach(() => {
    FakeEventSource.instances = [];
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', FakeEventSource);
    localStorage.setItem('logistics_token', 'jwt-token');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not connect when disabled or when no token exists', () => {
    const disabled = renderHook(() => useLiveEvents(false, vi.fn()));
    expect(FakeEventSource.instances).toHaveLength(0);
    disabled.unmount();

    localStorage.clear();
    renderHook(() => useLiveEvents(true, vi.fn()));
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('opens an authenticated stream and forwards parsed events', () => {
    const onEvent = vi.fn();
    renderHook(() => useLiveEvents(true, onEvent));

    expect(FakeEventSource.instances).toHaveLength(1);
    expect(FakeEventSource.instances[0].url).toBe('/api/events?token=jwt-token');

    act(() => FakeEventSource.instances[0].emit('shipment-updated', { id: 's1', status: 'IN_TRANSIT' }));
    act(() => vi.advanceTimersByTime(400));

    expect(onEvent).toHaveBeenCalledWith('shipment-updated', { id: 's1', status: 'IN_TRANSIT' });
  });

  it('coalesces a burst of the same event type and keeps the latest payload', () => {
    const onEvent = vi.fn();
    renderHook(() => useLiveEvents(true, onEvent));
    const source = FakeEventSource.instances[0];

    act(() => {
      source.emit('stock-adjusted', { id: 'stock-1', quantity: 1 });
      source.emit('stock-adjusted', { id: 'stock-1', quantity: 2 });
      source.emit('stock-adjusted', { id: 'stock-1', quantity: 3 });
    });
    act(() => vi.advanceTimersByTime(399));
    expect(onEvent).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledWith('stock-adjusted', { id: 'stock-1', quantity: 3 });
  });

  it('ignores malformed frames and cleans up on unmount', () => {
    const onEvent = vi.fn();
    const { unmount } = renderHook(() => useLiveEvents(true, onEvent));
    const source = FakeEventSource.instances[0];

    act(() => source.emit('shipment-created', 'not-json'));
    act(() => vi.advanceTimersByTime(400));
    expect(onEvent).toHaveBeenCalledWith('shipment-created', {});

    unmount();
    expect(source.closed).toBe(true);
  });
});
