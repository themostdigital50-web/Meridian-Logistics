import {
  Boxes,
  Building2,
  ChevronDown,
  FileBarChart,
  Info,
  LayoutDashboard,
  LogOut,
  Package,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { User, Warehouse } from '../types';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user: User;
  onLogout: () => void;
  warehouses: Warehouse[];
  selectedWarehouse: string;
  setSelectedWarehouse: (warehouseId: string) => void;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface MenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

export function Sidebar({
  activeTab,
  setActiveTab,
  user,
  onLogout,
  warehouses,
  selectedWarehouse,
  setSelectedWarehouse,
  collapsed,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const menuItems: MenuItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'shipments', label: 'Shipments', icon: Package },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    ...(user.role === 'ADMIN' || user.role === 'MANAGER'
      ? [
          { id: 'employees', label: 'Employees', icon: Users },
          { id: 'reports', label: 'Reports', icon: FileBarChart },
        ]
      : []),
    { id: 'company', label: 'Company', icon: Info },
  ];

  const navigate = (id: string) => {
    setActiveTab(id);
    onCloseMobile();
  };

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-navy-900 text-slate-300 border-r border-navy-800 shrink-0 transition-[width,transform] duration-200 lg:static lg:translate-x-0 ${
        collapsed ? 'lg:w-20' : 'lg:w-64'
      } w-64 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
    >
      <div className="h-16 flex items-center gap-3 px-4 border-b border-navy-800 bg-navy-950">
        <img
          src="/meridian-logo-light.png"
          alt="Meridian Logistics Group"
          className="w-10 h-10 object-contain shrink-0 animate-live rounded-full"
        />
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-white font-bold text-sm leading-none tracking-[0.14em] uppercase truncate">
              Meridian
            </p>
            <p className="text-[9px] tracking-[0.24em] uppercase text-teal-300 mt-1">Logistics Group</p>
          </div>
        )}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="ml-auto p-1 rounded text-slate-400 hover:text-white lg:hidden"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {(user.role === 'ADMIN' || user.role === 'MANAGER') && (
        <div className={`p-4 border-b border-navy-800 ${collapsed ? 'lg:hidden' : ''}`}>
          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-teal-400" /> Warehouse context
          </label>
          <div className="relative">
            <select
              value={selectedWarehouse}
              onChange={(event) => setSelectedWarehouse(event.target.value)}
              className="w-full bg-navy-800 text-white text-xs rounded-lg px-3 py-2 border border-navy-700 appearance-none focus:outline-none focus:ring-2 focus:ring-teal-500 font-medium"
            >
              {user.role === 'ADMIN' && <option value="ALL">All warehouses (global)</option>}
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} ({warehouse.code})
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>
        </div>
      )}

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={collapsed ? item.label : undefined}
              onClick={() => navigate(item.id)}
              className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-navy-700 text-white shadow-sm'
                  : 'text-slate-400 hover:bg-navy-800 hover:text-white'
              } ${collapsed ? 'lg:justify-center lg:px-0' : ''}`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-teal-400" />
              )}
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-teal-300' : ''}`} />
              <span className={collapsed ? 'lg:hidden' : ''}>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-navy-800 bg-navy-950">
        <div className={`flex items-center gap-3 mb-3 ${collapsed ? 'lg:justify-center' : ''}`}>
          <div className="w-9 h-9 rounded-full bg-navy-800 border border-teal-500/40 flex items-center justify-center text-white font-bold text-sm shrink-0">
            {user.fullName.charAt(0)}
          </div>
          <div className={`overflow-hidden flex-1 ${collapsed ? 'lg:hidden' : ''}`}>
            <p className="text-white text-sm font-medium truncate">{user.fullName}</p>
            <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-navy-950 text-teal-300 border border-teal-500/30">
              {user.role}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? 'Sign out' : undefined}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-navy-800 hover:bg-red-950/60 hover:text-red-300 text-slate-300 text-xs font-medium border border-navy-700 hover:border-red-800/50 transition-colors ${
            collapsed ? 'lg:px-0' : ''
          }`}
        >
          <LogOut className="w-4 h-4" />
          <span className={collapsed ? 'lg:hidden' : ''}>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
