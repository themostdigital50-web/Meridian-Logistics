import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Login } from './components/Login';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { apiFetch } from './lib/api';
import { useLiveEvents } from './lib/useLiveEvents';
import type { User, Warehouse } from './types';

const Dashboard = lazy(() => import('./components/Dashboard').then((m) => ({ default: m.Dashboard })));
const Shipments = lazy(() => import('./components/Shipments').then((m) => ({ default: m.Shipments })));
const Inventory = lazy(() => import('./components/Inventory').then((m) => ({ default: m.Inventory })));
const Employees = lazy(() => import('./components/Employees').then((m) => ({ default: m.Employees })));
const Reports = lazy(() => import('./components/Reports').then((m) => ({ default: m.Reports })));
const Company = lazy(() => import('./components/Company').then((m) => ({ default: m.Company })));

interface Session {
  token: string;
  user: User;
}

const readSession = (): Session | null => {
  try {
    const savedToken = localStorage.getItem('logistics_token');
    const savedUser = localStorage.getItem('logistics_user');
    if (savedToken && savedUser) {
      return { token: savedToken, user: JSON.parse(savedUser) as User };
    }
  } catch {
    localStorage.removeItem('logistics_token');
    localStorage.removeItem('logistics_user');
  }
  return null;
};

function PageLoader() {
  return (
    <div className="p-8 text-sm text-slate-500 font-medium" role="status">
      Loading…
    </div>
  );
}

export function App() {
  const [session] = useState(readSession);
  const [user, setUser] = useState<User | null>(session?.user ?? null);
  const [token, setToken] = useState<string | null>(session?.token ?? null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState(session?.user.warehouseId ?? 'ALL');
  const [globalSearch, setGlobalSearch] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shipmentRevision, setShipmentRevision] = useState(0);
  const [inventoryRevision, setInventoryRevision] = useState(0);
  const [trackingRevision, setTrackingRevision] = useState(0);

  const handleLiveEvent = useCallback((type: string) => {
    if (type === 'shipment-created' || type === 'shipment-updated') {
      setShipmentRevision((value) => value + 1);
    } else if (type === 'stock-adjusted') {
      setInventoryRevision((value) => value + 1);
    } else if (type === 'shipment-location' || type === 'shipment-milestone' || type === 'eta-updated') {
      setTrackingRevision((value) => value + 1);
    }
  }, []);

  useLiveEvents(Boolean(token && user), handleLiveEvent);

  useEffect(() => {
    if (!token) return;
    apiFetch<Warehouse[]>('/api/warehouses')
      .then((data) => {
        if (Array.isArray(data)) setWarehouses(data);
      })
      .catch((error: unknown) => console.error('Could not load warehouses', error));
  }, [token]);

  const handleLogin = (loggedInUser: User, authToken: string) => {
    setUser(loggedInUser);
    setToken(authToken);
    setSelectedWarehouse(loggedInUser.warehouseId);
    setActiveTab('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem('logistics_token');
    localStorage.removeItem('logistics_user');
    setUser(null);
    setToken(null);
    setGlobalSearch('');
    setMobileMenuOpen(false);
  };

  const handleGlobalSearch = (term: string) => {
    setGlobalSearch(term);
    setActiveTab('shipments');
    setMobileMenuOpen(false);
  };

  if (!user || !token) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="flex h-screen bg-slate-100 font-sans overflow-hidden text-slate-800">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-navy-900/50 z-30 lg:hidden"
        />
      )}

      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onLogout={handleLogout}
        warehouses={warehouses}
        selectedWarehouse={selectedWarehouse}
        setSelectedWarehouse={setSelectedWarehouse}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          user={user}
          warehouses={warehouses}
          selectedWarehouse={selectedWarehouse}
          onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onGlobalSearch={handleGlobalSearch}
          onNavigate={setActiveTab}
          inventoryRevision={inventoryRevision}
        />

        <main className="flex-1 overflow-y-auto">
          <Suspense fallback={<PageLoader />}>
          {activeTab === 'dashboard' && (
            <Dashboard user={user} selectedWarehouse={selectedWarehouse} />
          )}
          {activeTab === 'shipments' && (
            <Shipments
              user={user}
              selectedWarehouse={selectedWarehouse}
              globalSearch={globalSearch}
              setGlobalSearch={setGlobalSearch}
              liveRevision={shipmentRevision}
              trackingRevision={trackingRevision}
            />
          )}
          {activeTab === 'inventory' && (
            <Inventory
              user={user}
              selectedWarehouse={selectedWarehouse}
              liveRevision={inventoryRevision}
            />
          )}
          {activeTab === 'employees' && (
            <Employees user={user} selectedWarehouse={selectedWarehouse} warehouses={warehouses} />
          )}
          {activeTab === 'reports' && <Reports selectedWarehouse={selectedWarehouse} />}
          {activeTab === 'company' && <Company user={user} warehouses={warehouses} />}
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export default App;
