import type { Response } from 'express';
import { Role } from '@prisma/client';

interface StreamClient {
  response: Response;
  role: Role;
  warehouseId: string;
  heartbeat: ReturnType<typeof setInterval>;
}

const clients = new Set<StreamClient>();

/** Register a new SSE connection and start its keep-alive heartbeat. */
export const addEventClient = (client: Omit<StreamClient, 'heartbeat'>): StreamClient => {
  const entry: StreamClient = {
    ...client,
    heartbeat: setInterval(() => {
      try {
        entry.response.write(': ping\n\n');
      } catch {
        removeEventClient(entry);
      }
    }, 25_000),
  };

  clients.add(entry);
  return entry;
};

export const removeEventClient = (client: StreamClient): void => {
  clearInterval(client.heartbeat);
  clients.delete(client);
};

/**
 * Push an event to every client allowed to see that warehouse.
 * Admin clients receive all warehouses; managers and employees only their own.
 */
export const broadcast = (
  type: string,
  payload: Record<string, unknown>,
  warehouseId: string,
): void => {
  const frame = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;

  for (const client of [...clients]) {
    if (client.role !== Role.ADMIN && client.warehouseId !== warehouseId) continue;
    try {
      client.response.write(frame);
    } catch {
      removeEventClient(client);
    }
  }
};
