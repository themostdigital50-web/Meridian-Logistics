import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Clock,
  Package,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { apiFetch, formatDate } from '../lib/api';
import { EmptyState, RoleBadge, StatCard, StatusBadge, TrendChart } from './ui';
import type { DashboardData } from '../types';

interface DashboardProps {
  user: { fullName: string; role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' };
  selectedWarehouse: string;
}

type Tone = 'slate' | 'blue' | 'amber' | 'red' | 'emerald' | 'indigo';

interface MetricCard {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone: Tone;
}

export function Dashboard({ user, selectedWarehouse }: DashboardProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const isManagement = user.role !== 'EMPLOYEE';

  const fetchStats = useCallback(async () => {
    try {
      const result = await apiFetch<DashboardData>(
        `/api/dashboard/stats?warehouseId=${encodeURIComponent(selectedWarehouse)}`,
      );
      setData(result);
      setLastUpdated(new Date());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard data');
    }
  }, [selectedWarehouse]);

  useEffect(() => {
    let interval: number | undefined;

    const stop = () => {
      if (interval !== undefined) window.clearInterval(interval);
      interval = undefined;
    };
    const start = () => {
      stop();
      fetchStats();
      interval = window.setInterval(fetchStats, 15000);
    };
    const onVisibilityChange = () => {
      if (document.hidden) stop();
      else start();
    };

    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchStats]);

  if (!data) {
    return (
      <div className="p-8 text-sm text-slate-500 font-medium">
        {error || 'Loading operational overview...'}
      </div>
    );
  }

  const { metrics, lowStockItems, delayedShipmentsList, activityLogs, employeeActivity, warehouseActivity } =
    data;

  const cards: MetricCard[] = [
    { label: 'Total Shipments', value: metrics.totalShipments, icon: Package, tone: 'blue' },
    { label: 'Incoming', value: metrics.incomingShipments, icon: ArrowDownLeft, tone: 'indigo' },
    { label: 'Outgoing', value: metrics.outgoingShipments, icon: ArrowUpRight, tone: 'blue' },
    { label: 'Pending', value: metrics.pendingShipments, icon: Clock, tone: 'amber' },
    { label: 'In Transit', value: metrics.inTransitShipments, icon: Truck, tone: 'indigo' },
    { label: 'Delayed', value: metrics.delayedShipments, icon: AlertTriangle, tone: 'red' },
    { label: 'Completed', value: metrics.completedShipments, icon: CheckCircle2, tone: 'emerald' },
    { label: 'On-time Rate', value: `${metrics.onTimeRate}%`, icon: Package, tone: 'emerald' },
  ];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="p-6 lg:p-8 space-y-6 bg-slate-50/60 min-h-full">
      <div className="relative overflow-hidden rounded-2xl bg-navy-900 text-white p-6 brand-grid animate-enter">
        <div className="absolute -right-16 -top-20 w-72 h-72 rounded-full bg-teal-500/10 blur-3xl" />
        <img
          src="/meridian-logo-light.png"
          alt=""
          aria-hidden="true"
          className="absolute right-6 top-1/2 -translate-y-1/2 w-28 h-28 object-contain opacity-20 hidden sm:block"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] tracking-[0.24em] uppercase text-teal-300">Meridian Logistics Group</p>
            <h1 className="text-xl font-bold mt-2">
              {greeting}, {user.fullName.split(' ')[0]}
            </h1>
            <p className="text-xs text-navy-100 mt-1.5">
              Live operational overview across {selectedWarehouse === 'ALL' ? 'all warehouses' : 'your warehouse'}.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-navy-100 bg-white/10 border border-white/15 rounded-lg px-3 py-2 backdrop-blur-sm">
            <span className="w-2 h-2 rounded-full bg-teal-400 animate-live" />
            Live · 15s ·{' '}
            {lastUpdated ? `updated ${lastUpdated.toLocaleTimeString('en-ZA')}` : 'syncing'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((card) => (
          <StatCard
            key={card.label}
            label={card.label}
            value={card.value}
            icon={card.icon}
            tone={card.tone}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Low-stock alerts</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">Items at or below their reorder level</p>
            </div>
            <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
              {metrics.lowStockCount} alerts
            </span>
          </div>
          {lowStockItems.length === 0 ? (
            <EmptyState message="All stock levels are healthy." />
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {lowStockItems.slice(0, 8).map((item) => (
                <div key={item.id} className="px-6 py-3 flex items-center gap-4">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Boxes className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-800 truncate">{item.name}</p>
                    <p className="text-[10px] text-slate-500 truncate">{item.sku} · {item.warehouse}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold text-amber-700 tabular-nums">
                      {item.quantity} <span className="font-medium text-slate-400">/ {item.reorderLevel}</span>
                    </p>
                    <p className="text-[9px] text-slate-400 uppercase">{item.unit}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Delayed shipments</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">Shipments requiring attention</p>
            </div>
            <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
              {delayedShipmentsList.length} delayed
            </span>
          </div>
          {delayedShipmentsList.length === 0 ? (
            <EmptyState message="No delayed shipments. Everything is on schedule." />
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {delayedShipmentsList.slice(0, 8).map((shipment) => (
                <div key={shipment.id} className="px-6 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-slate-900">{shipment.referenceNumber}</p>
                    <p className="text-[10px] text-slate-500 truncate">{shipment.destinationAddress}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={shipment.status} />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Due {formatDate(shipment.expectedDelivery)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
          <h2 className="text-sm font-bold text-slate-900">Shipment performance</h2>
          <p className="text-[11px] text-slate-500 mt-0.5 mb-4">Last 14 days · registrations per day</p>
          <TrendChart points={data.shipmentTrend} />
        </section>

        {isManagement && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Warehouse className="w-4 h-4 text-navy-700" /> Warehouse activity
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {warehouseActivity.map((wh) => (
                <div key={wh.id} className="px-6 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800 truncate">{wh.name}</p>
                    <span className="text-[10px] font-bold text-slate-500">{wh.total} shipments</span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-500">
                    <span className="text-teal-700">{wh.delivered} delivered</span>
                    <span className="text-red-600">{wh.delayed} delayed</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {isManagement && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-navy-700" /> Employee activity
              </h2>
            </div>
            {employeeActivity.length === 0 ? (
              <EmptyState message="No activity recorded yet." />
            ) : (
              <div className="divide-y divide-slate-100">
                {employeeActivity.map((entry) => (
                  <div key={entry.userId} className="px-6 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{entry.name}</p>
                      <RoleBadge role={entry.role} />
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-slate-900 tabular-nums">{entry.actions} actions</p>
                      <p className="text-[10px] text-slate-400">{formatDate(entry.lastActive)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {isManagement && activityLogs.length > 0 && (
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Recent warehouse activity</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold">
                <tr>
                  <th className="py-3 px-6">Activity</th>
                  <th className="py-3 px-6">User</th>
                  <th className="py-3 px-6">Warehouse</th>
                  <th className="py-3 px-6">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activityLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-6 text-slate-700">{log.description}</td>
                    <td className="py-3 px-6 text-slate-600">{log.user.fullName}</td>
                    <td className="py-3 px-6 text-slate-600">{log.warehouse.name}</td>
                    <td className="py-3 px-6 text-slate-500 whitespace-nowrap">{formatDate(log.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
