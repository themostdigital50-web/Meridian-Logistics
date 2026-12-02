import { Role } from '@prisma/client';
import type { Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addEventClient, broadcast, removeEventClient } from '../src/events';

const responseWithWrite = (write = vi.fn()) => ({ write }) as unknown as Response;

describe('event hub', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('broadcasts only to clients allowed to see the warehouse', () => {
    const adminWrite = vi.fn();
    const matchingWrite = vi.fn();
    const otherWarehouseWrite = vi.fn();

    const admin = addEventClient({
      response: responseWithWrite(adminWrite),
      role: Role.ADMIN,
      warehouseId: 'admin-warehouse',
    });
    const matching = addEventClient({
      response: responseWithWrite(matchingWrite),
      role: Role.EMPLOYEE,
      warehouseId: 'warehouse-1',
    });
    const other = addEventClient({
      response: responseWithWrite(otherWarehouseWrite),
      role: Role.MANAGER,
      warehouseId: 'warehouse-2',
    });

    broadcast('stock-adjusted', { id: 'stock-1' }, 'warehouse-1');

    expect(adminWrite).toHaveBeenCalledTimes(1);
    expect(matchingWrite).toHaveBeenCalledTimes(1);
    expect(otherWarehouseWrite).not.toHaveBeenCalled();
    expect(matchingWrite.mock.calls[0][0]).toContain('event: stock-adjusted');
    expect(matchingWrite.mock.calls[0][0]).toContain('data: {"id":"stock-1"}');

    removeEventClient(admin);
    removeEventClient(matching);
    removeEventClient(other);
  });

  it('sends heartbeat frames and clears timers when removed', () => {
    const write = vi.fn();
    const client = addEventClient({
      response: responseWithWrite(write),
      role: Role.EMPLOYEE,
      warehouseId: 'warehouse-1',
    });

    vi.advanceTimersByTime(25_000);
    expect(write).toHaveBeenCalledWith(': ping\n\n');

    removeEventClient(client);
    write.mockClear();
    vi.advanceTimersByTime(50_000);
    expect(write).not.toHaveBeenCalled();
  });
});
