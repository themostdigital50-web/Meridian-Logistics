import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, Eye, Plus, Search, X } from 'lucide-react';
import { apiFetch, formatDate, formatDateTime, toDateInput } from '../lib/api';
import { useTable } from '../lib/useTable';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  Pagination,
  SortHeader,
  StatusBadge,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './ui';
import { ShipmentTracking } from './ShipmentTracking';
import type { Product, Shipment, ShipmentStatus, User, Warehouse } from '../types';

interface ShipmentsProps {
  user: User;
  selectedWarehouse: string;
  globalSearch: string;
  setGlobalSearch: (value: string) => void;
  liveRevision: number;
  trackingRevision: number;
}

interface DraftItem {
  productId: string;
  quantity: number;
}

const statuses: (ShipmentStatus | 'ALL')[] = [
  'ALL',
  'PENDING',
  'IN_TRANSIT',
  'DELIVERED',
  'DELAYED',
  'CANCELLED',
];

export function Shipments({ user, selectedWarehouse, globalSearch, setGlobalSearch, liveRevision, trackingRevision }: ShipmentsProps) {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | 'ALL'>('ALL');
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<Shipment | null>(null);
  const [saving, setSaving] = useState(false);

  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationWarehouseId, setDestinationWarehouseId] = useState('');
  const [expectedDelivery, setExpectedDelivery] = useState(toDateInput());
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  const [detailStatus, setDetailStatus] = useState<ShipmentStatus>('PENDING');
  const [detailNotes, setDetailNotes] = useState('');

  const table = useTable(shipments, 'createdAt');

  const fetchShipments = useCallback(async () => {
    try {
      const params = new URLSearchParams({ warehouseId: selectedWarehouse });
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (globalSearch.trim()) params.set('search', globalSearch.trim());
      const result = await apiFetch<Shipment[]>(`/api/shipments?${params.toString()}`);
      setShipments(result);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load shipments');
    }
  }, [selectedWarehouse, statusFilter, globalSearch]);

  useEffect(() => {
    fetchShipments();
  }, [fetchShipments, liveRevision]);

  useEffect(() => {
    apiFetch<Product[]>('/api/products')
      .then((data) => setProducts(Array.isArray(data) ? data : []))
      .catch(() => undefined);
    apiFetch<Warehouse[]>('/api/warehouses')
      .then((data) => setWarehouses(Array.isArray(data) ? data : []))
      .catch(() => undefined);
  }, []);

  const openCreate = () => {
    setDestinationAddress('');
    setDestinationWarehouseId('');
    setExpectedDelivery(toDateInput());
    setDraftItems([]);
    setError('');
    setShowCreate(true);
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch<Shipment>('/api/shipments', {
        method: 'POST',
        body: JSON.stringify({
          destinationAddress,
          destinationWarehouseId: destinationWarehouseId || null,
          expectedDelivery,
          items: draftItems.filter((item) => item.productId && item.quantity > 0),
        }),
      });
      setShowCreate(false);
      await fetchShipments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register shipment');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = (shipment: Shipment) => {
    setSelected(shipment);
    setDetailStatus(shipment.status);
    setDetailNotes('');
    setError('');
  };

  const handleStatusUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      const updated = await apiFetch<Shipment>(`/api/shipments/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: detailStatus, notes: detailNotes }),
      });
      setSelected(updated);
      setDetailNotes('');
      await fetchShipments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update shipment status');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 bg-slate-50/60 min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-navy-900">Shipment Operations</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-bold text-teal-700">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-live" /> Live
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Register, track and update shipments across locations.</p>
        </div>
        <button type="button" onClick={openCreate} className={primaryButtonClass}>
          <Plus className="w-4 h-4" /> Register Shipment
        </button>
      </div>

      {error && !showCreate && !selected && <ErrorBanner message={error} />}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={globalSearch}
              onChange={(event) => setGlobalSearch(event.target.value)}
              placeholder="Search reference, destination or warehouse..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as ShipmentStatus | 'ALL')}
            className={`${inputClass} w-auto min-w-40`}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status === 'ALL' ? 'All statuses' : status.replace('_', ' ')}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'DELAYED' ? 'ALL' : 'DELAYED')}
            className={`${secondaryButtonClass} ${statusFilter === 'DELAYED' ? '!border-red-300 !text-red-700 !bg-red-50' : ''}`}
          >
            <AlertTriangle className="w-4 h-4" /> Delayed only
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[760px]">
            <thead className="bg-slate-50/70 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <SortHeader label="Reference" columnKey="referenceNumber" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} className="px-6" />
                <SortHeader label="Origin → Destination" columnKey="destinationAddress" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <th className="py-3 px-4">Items</th>
                <SortHeader label="Expected" columnKey="expectedDelivery" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <SortHeader label="Status" columnKey="status" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table.paged.map((shipment) => (
                <tr key={shipment.id} className="hover:bg-slate-50/60">
                  <td className="py-3.5 px-6 font-mono font-bold text-slate-900">{shipment.referenceNumber}</td>
                  <td className="py-3.5 px-4">
                    <p className="text-slate-500 text-[10px]">{shipment.originWarehouse?.code}</p>
                    <p className="text-slate-800 font-medium truncate max-w-xs">{shipment.destinationAddress}</p>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 tabular-nums">{shipment.items.length}</td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{formatDate(shipment.expectedDelivery)}</td>
                  <td className="py-3.5 px-4"><StatusBadge status={shipment.status} /></td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openDetail(shipment)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-[11px] font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {table.total === 0 && <EmptyState message="No shipments match the current filters." />}
        </div>
        <Pagination page={table.page} pageCount={table.pageCount} total={table.total} onChange={table.setPage} />
      </div>

      {showCreate && (
        <Modal
          title="Register New Shipment"
          subtitle="A reference number is assigned automatically."
          onClose={() => setShowCreate(false)}
        >
          {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className={labelClass}>Destination address</label>
              <input
                required
                value={destinationAddress}
                onChange={(event) => setDestinationAddress(event.target.value)}
                placeholder="Street, city, province"
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Destination warehouse (optional)</label>
                <select value={destinationWarehouseId} onChange={(event) => setDestinationWarehouseId(event.target.value)} className={inputClass}>
                  <option value="">External address</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Expected delivery</label>
                <input
                  type="date"
                  required
                  value={expectedDelivery}
                  onChange={(event) => setExpectedDelivery(event.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Shipment items</p>
                <button
                  type="button"
                  onClick={() => setDraftItems((items) => [...items, { productId: products[0]?.id ?? '', quantity: 1 }])}
                  className="text-[11px] font-semibold text-navy-800 hover:text-navy-950"
                >
                  + Add item
                </button>
              </div>
              {draftItems.length === 0 ? (
                <p className="px-4 py-4 text-[11px] text-slate-500">No items added. You can register an empty shipment and add details later.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {draftItems.map((item, index) => (
                    <div key={index} className="px-4 py-3 flex gap-2 items-center">
                      <select
                        value={item.productId}
                        onChange={(event) =>
                          setDraftItems((items) => items.map((draft, i) => (i === index ? { ...draft, productId: event.target.value } : draft)))
                        }
                        className={inputClass}
                      >
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>{product.sku} · {product.name}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(event) =>
                          setDraftItems((items) => items.map((draft, i) => (i === index ? { ...draft, quantity: Number(event.target.value) } : draft)))
                        }
                        className={`${inputClass} w-24`}
                      />
                      <button
                        type="button"
                        onClick={() => setDraftItems((items) => items.filter((_, i) => i !== index))}
                        className="p-2 text-slate-400 hover:text-red-600"
                        aria-label="Remove item"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className={secondaryButtonClass}>Cancel</button>
              <button type="submit" disabled={saving} className={primaryButtonClass}>
                {saving ? 'Registering...' : 'Register shipment'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {selected && (
        <Modal
          title={selected.referenceNumber}
          subtitle={`Registered by ${selected.createdBy?.fullName ?? '—'} on ${formatDateTime(selected.createdAt)}`}
          onClose={() => setSelected(null)}
          width="max-w-4xl"
        >
          {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <StatusBadge status={selected.status} />
            <span className="text-xs text-slate-500">
              Expected {formatDate(selected.expectedDelivery)} · To {selected.destinationAddress}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-3">Items</h4>
              <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                {selected.items.length === 0 && <p className="px-4 py-3 text-xs text-slate-500">No items recorded.</p>}
                {selected.items.map((item) => (
                  <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-700 truncate">{item.product?.name}</span>
                    <span className="font-bold text-slate-900 tabular-nums">{item.quantity} {item.product?.unit}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-3">Update status</h4>
              <form onSubmit={handleStatusUpdate} className="space-y-3">
                <select value={detailStatus} onChange={(event) => setDetailStatus(event.target.value as ShipmentStatus)} className={inputClass}>
                  {statuses.filter((status) => status !== 'ALL').map((status) => (
                    <option key={status} value={status}>{status.replace('_', ' ')}</option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={detailNotes}
                  onChange={(event) => setDetailNotes(event.target.value)}
                  placeholder="Optional note for the history log"
                  className={inputClass}
                />
                <button type="submit" disabled={saving} className={primaryButtonClass}>
                  {saving ? 'Saving...' : 'Save status'}
                </button>
              </form>
            </div>
          </div>

          <ShipmentTracking
            shipmentId={selected.id}
            refreshKey={trackingRevision}
            canShareLocation={user.role === 'ADMIN' || user.warehouseId === selected.originWarehouseId}
          />

          <div className="mt-6">
            <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-3">Shipment history</h4>
            <div className="relative border-l-2 border-slate-100 ml-2 space-y-4">
              {selected.history.map((entry) => (
                <div key={entry.id} className="pl-5 relative">
                  <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-navy-700 border-2 border-white" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800">{entry.newStatus.replace('_', ' ')}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(entry.timestamp)}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{entry.notes}</p>
                  <p className="text-[10px] text-slate-400">by {entry.updatedBy?.fullName}</p>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
