import { memo } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Role, ShipmentStatus, StockMovementType, TrendPoint } from '../types';
import type { SortDirection } from '../lib/useTable';

const shipmentStyles: Record<ShipmentStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_TRANSIT: 'bg-navy-50 text-navy-700 border-navy-200',
  DELIVERED: 'bg-teal-50 text-teal-700 border-teal-200',
  DELAYED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
};

const shipmentLabels: Record<ShipmentStatus, string> = {
  PENDING: 'Pending',
  IN_TRANSIT: 'In Transit',
  DELIVERED: 'Delivered',
  DELAYED: 'Delayed',
  CANCELLED: 'Cancelled',
};

function StatusBadgeImpl({ status }: { status: ShipmentStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border ${shipmentStyles[status]}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {shipmentLabels[status]}
    </span>
  );
}

const roleStyles: Record<Role, string> = {
  ADMIN: 'bg-navy-950 text-navy-100 border-navy-800',
  MANAGER: 'bg-navy-50 text-navy-700 border-navy-200',
  EMPLOYEE: 'bg-slate-100 text-slate-600 border-slate-200',
};

function RoleBadgeImpl({ role }: { role: Role }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${roleStyles[role]}`}>
      {role}
    </span>
  );
}

const movementStyles: Record<StockMovementType, string> = {
  IN: 'bg-teal-50 text-teal-700 border-teal-200',
  OUT: 'bg-red-50 text-red-700 border-red-200',
  SET: 'bg-navy-50 text-navy-800 border-navy-200',
};

function MovementBadgeImpl({ type }: { type: StockMovementType }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${movementStyles[type]}`}>
      {type}
    </span>
  );
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  width = 'max-w-lg',
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-900/50 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-white w-full ${width} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

function PaginationImpl({
  page,
  pageCount,
  total,
  onChange,
}: {
  page: number;
  pageCount: number;
  total: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-t border-slate-200 bg-slate-50/60">
      <p className="text-[11px] text-slate-500 font-medium">
        Page <span className="font-bold text-slate-800">{page}</span> of {pageCount} · {total} record{total === 1 ? '' : 's'}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function SortHeaderImpl({
  label,
  columnKey,
  sortKey,
  direction,
  onSort,
  className = '',
}: {
  label: string;
  columnKey: string;
  sortKey: string;
  direction: SortDirection;
  onSort: (key: string) => void;
  className?: string;
}) {
  return (
    <th className={`py-3 px-4 ${className}`}>
      <button
        type="button"
        onClick={() => onSort(columnKey)}
        className="inline-flex items-center gap-1 hover:text-slate-800 transition-colors"
      >
        {label}
        <span className={`text-[10px] ${sortKey === columnKey ? 'text-navy-700' : 'text-slate-300'}`}>
          {sortKey === columnKey ? (direction === 'asc' ? '▲' : '▼') : '↕'}
        </span>
      </button>
    </th>
  );
}

function EmptyStateImpl({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-slate-400">
      <Inbox className="w-8 h-8" />
      <p className="text-xs font-medium">{message}</p>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
      <AlertCircle className="w-4 h-4 shrink-0" />
      {message}
    </div>
  );
}

function StatCardImpl({
  label,
  value,
  icon: Icon,
  tone = 'slate',
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: 'slate' | 'blue' | 'amber' | 'red' | 'emerald' | 'indigo';
}) {
  const tones: Record<string, string> = {
    slate: 'text-slate-700 bg-slate-50 border-slate-200',
    blue: 'text-navy-700 bg-navy-50 border-navy-100',
    amber: 'text-amber-600 bg-amber-50 border-amber-100',
    red: 'text-red-600 bg-red-50 border-red-100',
    emerald: 'text-teal-700 bg-teal-50 border-teal-100',
    indigo: 'text-navy-700 bg-navy-50 border-indigo-100',
  };

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">{label}</p>
        <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{value}</p>
      </div>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${tones[tone]}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}

function TrendChartImpl({ points }: { points: TrendPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.count));
  return (
    <div className="h-44 flex items-end gap-1.5 px-1">
      {points.map((point) => (
        <div key={point.label} className="group flex-1 flex flex-col items-center justify-end gap-2 h-full">
          <span className="text-[9px] font-bold text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
            {point.count}
          </span>
          <div
            className="w-full rounded-t bg-navy-700/90 group-hover:bg-navy-800 transition-colors min-h-[3px]"
            style={{ height: `${Math.max(3, (point.count / max) * 100)}%` }}
            title={`${point.label}: ${point.count} shipment${point.count === 1 ? '' : 's'}`}
          />
          <span className="text-[8px] text-slate-400 tabular-nums truncate w-full text-center">
            {point.label.slice(5)}
          </span>
        </div>
      ))}
    </div>
  );
}

export const inputClass =
  'w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-shadow';

export const labelClass =
  'block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5';

export const primaryButtonClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50';

export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50';
/* Memoized pure presentational components to reduce table re-render cost. */
export const StatusBadge = memo(StatusBadgeImpl);
export const RoleBadge = memo(RoleBadgeImpl);
export const MovementBadge = memo(MovementBadgeImpl);
export const Pagination = memo(PaginationImpl);
export const SortHeader = memo(SortHeaderImpl);
export const EmptyState = memo(EmptyStateImpl);
export const StatCard = memo(StatCardImpl);
export const TrendChart = memo(TrendChartImpl);
