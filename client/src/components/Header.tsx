import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, Menu, PanelLeftClose, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { LowStockItem, User, Warehouse } from '../types';

interface HeaderProps {
  user: User;
  warehouses: Warehouse[];
  selectedWarehouse: string;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onGlobalSearch: (term: string) => void;
  onNavigate: (tab: string) => void;
  inventoryRevision: number;
}

export function Header({
  user,
  warehouses,
  selectedWarehouse,
  onToggleSidebar,
  onOpenMobileMenu,
  onGlobalSearch,
  onNavigate,
  inventoryRevision,
}: HeaderProps) {
  const [query, setQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [alerts, setAlerts] = useState<LowStockItem[]>([]);

  useEffect(() => {
    apiFetch<LowStockItem[]>(`/api/inventory/low-stock?warehouseId=${selectedWarehouse}`)
      .then((data) => setAlerts(Array.isArray(data) ? data : []))
      .catch(() => setAlerts([]));
  }, [selectedWarehouse, inventoryRevision]);

  const currentWarehouse =
    selectedWarehouse === 'ALL'
      ? 'Global Operations (All Warehouses)'
      : warehouses.find((warehouse) => warehouse.id === selectedWarehouse)?.name ||
        user.warehouse?.name;

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 shadow-xs">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          className="hidden lg:inline-flex p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
        <div className="min-w-0 flex items-center gap-3">
          <span className="hidden sm:block w-1 h-8 rounded-full bg-teal-500" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-navy-900 truncate">
              Meridian Operations Control
            </h2>
            <p className="hidden sm:block text-[10px] text-slate-400 truncate">Logistics Group · Enterprise Platform</p>
          </div>
          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 truncate">
            {currentWarehouse}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (query.trim()) onGlobalSearch(query.trim());
          }}
          className="relative hidden sm:block"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search shipment / SKU..."
            className="pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 w-52 lg:w-64"
          />
        </form>

        <div className="relative">
          <button
            type="button"
            onClick={() => setNotificationsOpen((open) => !open)}
            aria-label="Notifications"
            className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors relative"
          >
            <Bell className="w-4 h-4" />
            {alerts.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                {alerts.length > 9 ? '9+' : alerts.length}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 top-11 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <p className="text-xs font-bold text-slate-900">Low-stock alerts</p>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-live" />
                  Live · {alerts.length} active
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {alerts.slice(0, 8).map((alert) => (
                  <div key={alert.id} className="px-4 py-3 flex gap-3">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{alert.name}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {alert.sku} · {alert.quantity} / {alert.reorderLevel} {alert.unit} · {alert.warehouse}
                      </p>
                    </div>
                  </div>
                ))}
                {alerts.length === 0 && (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">No low-stock alerts.</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  onNavigate('inventory');
                }}
                className="w-full px-4 py-2.5 text-xs font-semibold text-navy-800 hover:bg-navy-50 border-t border-slate-200"
              >
                View inventory →
              </button>
            </div>
          )}
        </div>

        <div className="border-l border-slate-200 pl-3 sm:pl-4 flex items-center gap-2 sm:gap-3">
          <div className="text-right hidden md:block">
            <p className="text-xs font-bold text-slate-900">{user.fullName}</p>
            <p className="text-[10px] text-slate-500 font-semibold uppercase">{user.role}</p>
          </div>
          <div className="w-9 h-9 rounded-full bg-navy-900 text-white font-bold text-xs flex items-center justify-center shadow-xs shrink-0">
            {user.fullName.charAt(0)}
          </div>
        </div>
      </div>
    </header>
  );
}
