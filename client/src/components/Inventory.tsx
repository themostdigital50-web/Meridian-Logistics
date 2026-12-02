import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, History, Plus, Search } from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import { useTable } from '../lib/useTable';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  MovementBadge,
  Pagination,
  SortHeader,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './ui';
import type { InventoryStock, Product, Role, StockMovement, StockMovementType } from '../types';

interface InventoryProps {
  user: { role: Role };
  selectedWarehouse: string;
  liveRevision: number;
}

interface InventoryRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  warehouse: string;
  quantity: number;
  reorderLevel: number;
  unit: string;
  updatedAt: string;
  raw: InventoryStock;
}

export function Inventory({ user, selectedWarehouse, liveRevision }: InventoryProps) {
  const [inventory, setInventory] = useState<InventoryStock[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [showProductModal, setShowProductModal] = useState(false);
  const [showMovements, setShowMovements] = useState(false);
  const [adjusting, setAdjusting] = useState<InventoryStock | null>(null);
  const [saving, setSaving] = useState(false);

  const [movementType, setMovementType] = useState<StockMovementType>('IN');
  const [movementQuantity, setMovementQuantity] = useState(1);
  const [movementReason, setMovementReason] = useState('');

  const [sku, setSku] = useState('');
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState('');
  const [reorderLevel, setReorderLevel] = useState(10);
  const [unit, setUnit] = useState('units');
  const [description, setDescription] = useState('');

  const rows = useMemo<InventoryRow[]>(
    () =>
      inventory.map((item) => ({
        id: item.id,
        sku: item.product.sku,
        name: item.product.name,
        category: item.product.category,
        warehouse: item.warehouse.name,
        quantity: item.quantity,
        reorderLevel: item.product.reorderLevel,
        unit: item.product.unit,
        updatedAt: item.updatedAt,
        raw: item,
      })),
    [inventory],
  );

  const table = useTable(rows, 'name');
  const movementTable = useTable(movements, 'timestamp', 6);
  const lowStockCount = rows.filter((row) => row.quantity <= row.reorderLevel).length;

  const fetchInventory = useCallback(async () => {
    try {
      const params = new URLSearchParams({ warehouseId: selectedWarehouse });
      if (search.trim()) params.set('search', search.trim());
      const result = await apiFetch<InventoryStock[]>(`/api/inventory?${params.toString()}`);
      setInventory(result);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load inventory');
    }
  }, [selectedWarehouse, search]);

  const fetchMovements = useCallback(async () => {
    try {
      const result = await apiFetch<StockMovement[]>(
        `/api/inventory/movements?warehouseId=${encodeURIComponent(selectedWarehouse)}`,
      );
      setMovements(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load stock movements');
    }
  }, [selectedWarehouse]);

  useEffect(() => {
    fetchInventory();
    fetchMovements();
  }, [fetchInventory, fetchMovements, liveRevision]);

  useEffect(() => {
    apiFetch<Product[]>('/api/products')
      .then((data) => setProducts(Array.isArray(data) ? data : []))
      .catch(() => undefined);
  }, []);

  const openAdjust = (item: InventoryStock) => {
    setAdjusting(item);
    setMovementType('IN');
    setMovementQuantity(1);
    setMovementReason('');
    setError('');
  };

  const handleAdjust = async (event: FormEvent) => {
    event.preventDefault();
    if (!adjusting) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch<InventoryStock>(`/api/inventory/${adjusting.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          type: movementType,
          quantityChange: movementQuantity,
          reason: movementReason,
        }),
      });
      setAdjusting(null);
      await Promise.all([fetchInventory(), fetchMovements()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update stock');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateProduct = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const created = await apiFetch<Product>('/api/products', {
        method: 'POST',
        body: JSON.stringify({ sku, name: productName, category, reorderLevel, unit, description }),
      });
      setProducts((current) => [...current, created]);
      setShowProductModal(false);
      setSku('');
      setProductName('');
      setCategory('');
      setReorderLevel(10);
      setUnit('units');
      setDescription('');
      await fetchInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register product');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 bg-slate-50/60 min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-navy-900">Inventory Management</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-bold text-teal-700">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-live" /> Live
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Stock levels, movements and reorder alerts across warehouses.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShowMovements((value) => !value)} className={secondaryButtonClass}>
            <History className="w-4 h-4" /> {showMovements ? 'Hide' : 'Show'} movements
          </button>
          {(user.role === 'ADMIN' || user.role === 'MANAGER') && (
            <button type="button" onClick={() => { setError(''); setShowProductModal(true); }} className={primaryButtonClass}>
              <Plus className="w-4 h-4" /> Register Product
            </button>
          )}
        </div>
      </div>

      {error && !adjusting && !showProductModal && <ErrorBanner message={error} />}

      {lowStockCount > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="font-semibold">{lowStockCount} product{lowStockCount === 1 ? '' : 's'} at or below reorder level.</span>
          <span className="hidden sm:inline text-amber-700">Adjust stock or register an incoming delivery to resolve.</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search product name, SKU or category..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <p className="text-[11px] font-semibold text-slate-500">{products.length} products registered</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[820px]">
            <thead className="bg-slate-50/70 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <SortHeader label="SKU" columnKey="sku" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} className="px-6" />
                <SortHeader label="Product" columnKey="name" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <th className="py-3 px-4">Warehouse</th>
                <SortHeader label="Quantity" columnKey="quantity" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <th className="py-3 px-4">Status</th>
                <SortHeader label="Updated" columnKey="updatedAt" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table.paged.map((row) => {
                const isLow = row.quantity <= row.reorderLevel;
                return (
                  <tr key={row.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-6 font-mono font-bold text-slate-800">{row.sku}</td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-800">{row.name}</p>
                      <p className="text-[10px] text-slate-500">{row.category}</p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{row.warehouse}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900 tabular-nums">
                      {row.quantity} <span className="font-normal text-slate-400">{row.unit}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex px-2 py-1 rounded-full text-[10px] font-bold border ${
                        row.quantity === 0
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : isLow
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-teal-50 text-teal-700 border-teal-200'
                      }`}>
                        {row.quantity === 0 ? 'Out of stock' : isLow ? 'Low stock' : 'In stock'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">{formatDateTime(row.updatedAt)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openAdjust(row.raw)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-[11px] font-semibold"
                      >
                        Adjust
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {table.total === 0 && <EmptyState message="No inventory records found." />}
        </div>
        <Pagination page={table.page} pageCount={table.pageCount} total={table.total} onChange={table.setPage} />
      </div>

      {showMovements && (
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-navy-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Stock movement ledger</h2>
              <p className="text-[11px] text-slate-500">Every incoming, outgoing and adjusted quantity.</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[760px]">
              <thead className="bg-slate-50 text-slate-500 font-semibold">
                <tr>
                  <th className="py-3 px-6">Product</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Change</th>
                  <th className="py-3 px-4">Before → After</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">By</th>
                  <th className="py-3 px-4">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movementTable.paged.map((movement) => (
                  <tr key={movement.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-6">
                      <p className="font-semibold text-slate-800">{movement.product?.name ?? 'Unknown'}</p>
                      <p className="text-[10px] text-slate-500">{movement.warehouse?.name ?? '—'}</p>
                    </td>
                    <td className="py-3 px-4"><MovementBadge type={movement.type} /></td>
                    <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">{movement.quantity}</td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">{movement.previousQuantity} → {movement.newQuantity}</td>
                    <td className="py-3 px-4 text-slate-600">{movement.reason ?? '—'}</td>
                    <td className="py-3 px-4 text-slate-600">{movement.performedBy?.fullName}</td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{formatDateTime(movement.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {movementTable.total === 0 && <EmptyState message="No stock movements recorded yet." />}
          </div>
          <Pagination page={movementTable.page} pageCount={movementTable.pageCount} total={movementTable.total} onChange={movementTable.setPage} />
        </section>
      )}

      {adjusting && (
        <Modal
          title="Adjust Stock"
          subtitle={`${adjusting.product.sku} · ${adjusting.product.name} · current: ${adjusting.quantity}`}
          onClose={() => setAdjusting(null)}
        >
          {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
          <form onSubmit={handleAdjust} className="space-y-4">
            <div>
              <label className={labelClass}>Movement type</label>
              <select value={movementType} onChange={(event) => setMovementType(event.target.value as StockMovementType)} className={inputClass}>
                <option value="IN">Incoming stock (add)</option>
                <option value="OUT">Outgoing stock (remove)</option>
                <option value="SET">Set absolute quantity</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>{movementType === 'SET' ? 'New quantity' : 'Quantity'}</label>
              <input
                type="number"
                min="0"
                required
                value={movementQuantity}
                onChange={(event) => setMovementQuantity(Number(event.target.value))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Reason</label>
              <input
                value={movementReason}
                onChange={(event) => setMovementReason(event.target.value)}
                placeholder="e.g. Supplier delivery / Damaged goods"
                className={inputClass}
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setAdjusting(null)} className={secondaryButtonClass}>Cancel</button>
              <button type="submit" disabled={saving} className={primaryButtonClass}>
                {saving ? 'Saving...' : 'Save adjustment'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showProductModal && (
        <Modal title="Register Product" subtitle="Stock records are created for every warehouse." onClose={() => setShowProductModal(false)}>
          {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
          <form onSubmit={handleCreateProduct} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>SKU</label>
                <input required value={sku} onChange={(event) => setSku(event.target.value)} className={inputClass} placeholder="SKU-ELEC-001" />
              </div>
              <div>
                <label className={labelClass}>Category</label>
                <input required value={category} onChange={(event) => setCategory(event.target.value)} className={inputClass} placeholder="Electronics" />
              </div>
            </div>
            <div>
              <label className={labelClass}>Product name</label>
              <input required value={productName} onChange={(event) => setProductName(event.target.value)} className={inputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Reorder level</label>
                <input type="number" min="0" value={reorderLevel} onChange={(event) => setReorderLevel(Number(event.target.value))} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Unit</label>
                <input value={unit} onChange={(event) => setUnit(event.target.value)} className={inputClass} placeholder="pcs" />
              </div>
            </div>
            <div>
              <label className={labelClass}>Description (optional)</label>
              <textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} className={inputClass} />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowProductModal(false)} className={secondaryButtonClass}>Cancel</button>
              <button type="submit" disabled={saving} className={primaryButtonClass}>
                {saving ? 'Saving...' : 'Register product'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
