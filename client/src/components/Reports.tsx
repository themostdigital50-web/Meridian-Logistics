import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Clock,
  Download,
  Package,
  RefreshCw,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import { apiFetch, downloadCsv, formatDate, formatDateTime } from '../lib/api';
import { useTable } from '../lib/useTable';
import { EmptyState, ErrorBanner, Pagination, StatCard, StatusBadge, TrendChart } from './ui';
import type {
  DelayedReportItem,
  InventoryMovementReport,
  ReportSummary,
  WarehousePerformance,
} from '../types';

interface ReportsProps {
  selectedWarehouse: string;
}

type Period = 'daily' | 'monthly';

export function Reports({ selectedWarehouse }: ReportsProps) {
  const [period, setPeriod] = useState<Period>('daily');
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [movementReport, setMovementReport] = useState<InventoryMovementReport | null>(null);
  const [delayed, setDelayed] = useState<DelayedReportItem[]>([]);
  const [performance, setPerformance] = useState<WarehousePerformance[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null);

  const delayedTable = useTable(delayed, 'daysOverdue', 6);
  const movementTable = useTable(movementReport?.movements ?? [], 'timestamp', 5);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    const context = encodeURIComponent(selectedWarehouse);
    try {
      const [summaryData, movementData, delayedData, performanceData] = await Promise.all([
        apiFetch<ReportSummary>(`/api/reports/summary?warehouseId=${context}&period=${period}`),
        apiFetch<InventoryMovementReport>(`/api/reports/inventory-movement?warehouseId=${context}`),
        apiFetch<DelayedReportItem[]>(`/api/reports/delayed-shipments?warehouseId=${context}`),
        apiFetch<WarehousePerformance[]>(`/api/reports/warehouse-performance?warehouseId=${context}`),
      ]);
      setSummary(summaryData);
      setMovementReport(movementData);
      setDelayed(delayedData);
      setPerformance(performanceData);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load reports');
    } finally {
      setGeneratedAt(new Date());
      setLoading(false);
    }
  }, [selectedWarehouse, period]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleExport = () => {
    if (!summary) return;
    const rows: (string | number)[][] = [
      ['MERIDIAN LOGISTICS GROUP'],
      ['Operational Report'],
      ['Period', period],
      ['Warehouse context', selectedWarehouse === 'ALL' ? 'All warehouses' : selectedWarehouse],
      ['Generated', formatDateTime(new Date().toISOString())],
      [],
      ['SHIPMENT STATISTICS'],
      ['Total shipments', summary.shipmentStats.totalShipments],
      ['Delivered', summary.shipmentStats.delivered],
      ['Delayed', summary.shipmentStats.delayed],
      ['In transit', summary.shipmentStats.inTransit],
      ['Pending', summary.shipmentStats.pending],
      ['On-time rate (%)', summary.shipmentStats.onTimeRate],
      [],
      ['STATUS BREAKDOWN'],
      ...summary.statusBreakdown.map((item) => [item.status, item.count]),
      [],
      ['WAREHOUSE PERFORMANCE'],
      ['Warehouse', 'Code', 'Total', 'Delivered', 'Pending', 'Delayed', 'On-time %'],
      ...performance.map((wh) => [wh.name, wh.code, wh.total, wh.delivered, wh.pending, wh.delayed, wh.onTimeRate]),
      [],
      ['DELAYED SHIPMENTS'],
      ['Reference', 'Destination', 'Expected', 'Days overdue'],
      ...delayed.map((item) => [item.referenceNumber, item.destinationAddress, formatDate(item.expectedDelivery), item.daysOverdue]),
      [],
      ['AUDIT ACTIVITY'],
      ['Activity', 'User', 'Warehouse', 'Timestamp'],
      ...summary.activityLogs.map((log) => [log.description, log.user.fullName, log.warehouse.name, log.timestamp]),
    ];
    downloadCsv(`meridian-logistics-report-${period}-${selectedWarehouse}.csv`, rows);
  };

  if (loading && !summary) {
    return <div className="p-8 text-sm text-slate-500 font-medium">Loading reports...</div>;
  }

  if (!summary) {
    return (
      <div className="p-8">
        <ErrorBanner message={error || 'Reports are unavailable for this account.'} />
      </div>
    );
  }

  const { shipmentStats, statusBreakdown, trend, activityLogs } = summary;
  const totalForBreakdown = Math.max(1, shipmentStats.totalShipments);

  return (
    <div className="p-6 lg:p-8 space-y-6 bg-slate-50/60 min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-4">
          <img src="/meridian-logo.png" alt="Meridian Logistics Group" className="w-14 h-14 object-contain shrink-0" />
          <div>
            <p className="text-[10px] tracking-[0.22em] uppercase text-teal-700">Meridian Logistics Group</p>
            <h1 className="text-xl font-bold text-navy-900 mt-1">Historical & Operational Reports</h1>
            <p className="text-xs text-slate-500 mt-1">
              Shipment performance, inventory movement and warehouse statistics.
            </p>
            <p className="text-[10px] text-slate-400 mt-1.5">
              On demand · generated {generatedAt ? formatDateTime(generatedAt.toISOString()) : '—'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(['daily', 'monthly'] as Period[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPeriod(option)}
                className={`px-3 py-1.5 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                  period === option ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={fetchReports}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Total Shipments" value={shipmentStats.totalShipments} icon={Package} tone="blue" />
        <StatCard label="Delivered" value={shipmentStats.delivered} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Delayed" value={shipmentStats.delayed} icon={AlertTriangle} tone="red" />
        <StatCard label="Pending" value={shipmentStats.pending} icon={Clock} tone="amber" />
        <StatCard label="On-time Rate" value={`${shipmentStats.onTimeRate}%`} icon={TrendingUp} tone="indigo" />
        <StatCard label="Low-stock SKUs" value={summary.lowStockCount} icon={Boxes} tone="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 lg:col-span-2">
          <h2 className="text-sm font-bold text-slate-900">Shipment trend</h2>
          <p className="text-[11px] text-slate-500 mb-4">
            {period === 'daily' ? 'Last 14 days' : 'Last 12 months'} · registrations
          </p>
          <TrendChart points={trend} />
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
          <h2 className="text-sm font-bold text-slate-900">Status breakdown</h2>
          <p className="text-[11px] text-slate-500 mb-4">Distribution of all shipments</p>
          <div className="space-y-3">
            {statusBreakdown.map((item) => (
              <div key={item.status}>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-semibold text-slate-700">{item.status.replace('_', ' ')}</span>
                  <span className="font-bold text-slate-900 tabular-nums">{item.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-navy-700"
                    style={{ width: `${(item.count / totalForBreakdown) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Warehouse className="w-4 h-4 text-navy-700" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Warehouse performance</h2>
            <p className="text-[11px] text-slate-500">Throughput and on-time delivery by location.</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-slate-50 text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-6">Warehouse</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Delivered</th>
                <th className="py-3 px-4">Pending</th>
                <th className="py-3 px-4">Delayed</th>
                <th className="py-3 px-4">On-time rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {performance.map((wh) => (
                <tr key={wh.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-6">
                    <p className="font-semibold text-slate-800">{wh.name}</p>
                    <p className="text-[10px] text-slate-500">{wh.code} · {wh.location}</p>
                  </td>
                  <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">{wh.total}</td>
                  <td className="py-3 px-4 text-teal-700 font-semibold tabular-nums">{wh.delivered}</td>
                  <td className="py-3 px-4 text-amber-700 font-semibold tabular-nums">{wh.pending}</td>
                  <td className="py-3 px-4 text-red-700 font-semibold tabular-nums">{wh.delayed}</td>
                  <td className="py-3 px-4">
                    <span className={`font-bold tabular-nums ${wh.onTimeRate >= 80 ? 'text-teal-700' : wh.onTimeRate >= 50 ? 'text-amber-700' : 'text-slate-500'}`}>
                      {wh.onTimeRate}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {performance.length === 0 && <EmptyState message="No warehouse statistics available." />}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Inventory movement summary</h2>
            <p className="text-[11px] text-slate-500">Received vs issued units by product.</p>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {movementReport?.summary.map((item) => (
              <div key={item.sku} className="px-6 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{item.name}</p>
                  <p className="text-[10px] text-slate-500 font-mono">{item.sku}</p>
                </div>
                <div className="text-right shrink-0 text-[11px] font-semibold tabular-nums">
                  <span className="text-teal-700">+{item.received}</span>
                  <span className="text-slate-300 mx-1.5">/</span>
                  <span className="text-red-700">-{item.issued}</span>
                </div>
              </div>
            ))}
            {!movementReport?.summary.length && <EmptyState message="No inventory movements recorded." />}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Recent stock movements</h2>
            <p className="text-[11px] text-slate-500">Latest inventory adjustments and transfers.</p>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {movementTable.paged.map((movement) => (
              <div key={movement.id} className="px-6 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{movement.product?.name ?? 'Unknown'}</p>
                  <p className="text-[10px] text-slate-500 truncate">{movement.reason ?? movement.warehouse?.name}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] font-bold text-slate-900 tabular-nums">
                    {movement.previousQuantity} → {movement.newQuantity}
                  </p>
                  <p className="text-[10px] text-slate-400">{formatDate(movement.timestamp)}</p>
                </div>
              </div>
            ))}
            {movementTable.total === 0 && <EmptyState message="No stock movements recorded." />}
          </div>
          <Pagination page={movementTable.page} pageCount={movementTable.pageCount} total={movementTable.total} onChange={movementTable.setPage} />
        </section>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Delayed shipment report</h2>
              <p className="text-[11px] text-slate-500">Shipments past their expected delivery date.</p>
            </div>
          </div>
          <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
            {delayed.length} delayed
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[700px]">
            <thead className="bg-slate-50 text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-6">Reference</th>
                <th className="py-3 px-4">Origin → Destination</th>
                <th className="py-3 px-4">Expected</th>
                <th className="py-3 px-4">Days overdue</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {delayedTable.paged.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-6 font-mono font-bold text-slate-900">{item.referenceNumber}</td>
                  <td className="py-3 px-4">
                    <p className="text-[10px] text-slate-500">{item.originWarehouse?.code}</p>
                    <p className="text-slate-700 truncate max-w-xs">{item.destinationAddress}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatDate(item.expectedDelivery)}</td>
                  <td className="py-3 px-4 font-bold text-red-700 tabular-nums">{item.daysOverdue}d</td>
                  <td className="py-3 px-4"><StatusBadge status={item.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {delayedTable.total === 0 && <EmptyState message="No delayed shipments. Operations are on schedule." />}
        </div>
        <Pagination page={delayedTable.page} pageCount={delayedTable.pageCount} total={delayedTable.total} onChange={delayedTable.setPage} />
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Audit activity log</h2>
          <p className="text-[11px] text-slate-500">Historical record of operational actions.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-slate-50 text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-6">Activity</th>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Warehouse</th>
                <th className="py-3 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activityLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-6 text-slate-700">{log.description}</td>
                  <td className="py-3 px-4 text-slate-600">{log.user.fullName}</td>
                  <td className="py-3 px-4 text-slate-600">{log.warehouse.name}</td>
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{formatDateTime(log.timestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {activityLogs.length === 0 && <EmptyState message="No audit activity recorded." />}
        </div>
      </section>
    </div>
  );
}
