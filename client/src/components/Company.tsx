import { Building2, LifeBuoy, MapPin, Palette, ShieldCheck } from 'lucide-react';
import type { Role, User, Warehouse } from '../types';

interface CompanyProps {
  user: User;
  warehouses: Warehouse[];
}

const palette: { name: string; hex: string; className: string; note: string }[] = [
  { name: 'Deep navy', hex: '#16335A', className: 'bg-[#16335A]', note: 'Primary · headers, sidebar, actions' },
  { name: 'Cool slate', hex: '#64748B', className: 'bg-slate-500', note: 'Secondary surfaces and text' },
  { name: 'White', hex: '#FFFFFF', className: 'bg-white border border-slate-300', note: 'Main interface' },
  { name: 'Teal', hex: '#00B1A4', className: 'bg-[#00B1A4]', note: 'Accent · successful operations' },
  { name: 'Amber', hex: '#D97706', className: 'bg-amber-600', note: 'Warnings and pending shipments' },
  { name: 'Red', hex: '#DC2626', className: 'bg-red-600', note: 'Critical alerts' },
];

const guide: { role: Role; title: string; detail: string }[] = [
  { role: 'ADMIN', title: 'Full system control', detail: 'Users, roles, warehouses, reports and configuration.' },
  { role: 'MANAGER', title: 'Operational oversight', detail: 'Dashboard, reports, employee oversight and product registration.' },
  { role: 'EMPLOYEE', title: 'Operations only', detail: 'Shipment and inventory work in the assigned warehouse.' },
];

export function Company({ user, warehouses }: CompanyProps) {
  return (
    <div className="p-6 lg:p-8 space-y-6 bg-slate-50/60 min-h-full">
      <section className="relative overflow-hidden rounded-2xl bg-navy-900 text-white p-8 brand-grid">
        <div className="absolute -right-20 -top-24 w-80 h-80 rounded-full bg-teal-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-6 justify-between">
          <div className="flex items-center gap-6">
            <img
              src="/meridian-logo-light.png"
              alt="Meridian Logistics Group compass logo"
              className="w-24 h-24 object-contain"
            />
            <div>
              <p className="text-[10px] tracking-[0.3em] uppercase text-teal-300">Company documentation</p>
              <h1 className="text-2xl font-bold uppercase tracking-wide mt-2">Meridian Logistics Group</h1>
              <p className="text-sm text-navy-100 mt-2 max-w-xl">
                A multi-location logistics and warehouse operation. This platform is the shared source of truth
                for shipments, stock and the teams that move them.
              </p>
            </div>
          </div>
          <div className="flex gap-6">
            <div>
              <p className="text-2xl font-bold text-teal-300">{warehouses.length}</p>
              <p className="text-[10px] uppercase tracking-wider text-navy-200">Warehouses</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-teal-300">24/7</p>
              <p className="text-[10px] uppercase tracking-wider text-navy-200">Operations</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-navy-900">Our locations</h2>
              <p className="text-[11px] text-slate-500">Warehouses connected to this platform</p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {warehouses.map((warehouse) => (
              <div key={warehouse.id} className="px-6 py-4 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-navy-900">
                    {warehouse.name} <span className="font-mono text-slate-400">({warehouse.code})</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{warehouse.address}</p>
                  <p className="text-[10px] text-slate-400">{warehouse.location}</p>
                </div>
              </div>
            ))}
            {warehouses.length === 0 && (
              <p className="px-6 py-6 text-xs text-slate-500">Loading warehouse directory...</p>
            )}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <Palette className="w-4 h-4 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-navy-900">Brand standards</h2>
              <p className="text-[11px] text-slate-500">Colours used across the application, reports and exports</p>
            </div>
          </div>
          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {palette.map((color) => (
              <div key={color.name} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3">
                <span className={`w-9 h-9 rounded-lg shrink-0 ${color.className}`} />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-navy-900">{color.name}</p>
                  <p className="font-mono text-[10px] text-slate-500">{color.hex}</p>
                  <p className="text-[10px] text-slate-400 truncate">{color.note}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-700" />
          <div>
            <h2 className="text-sm font-bold text-navy-900">Access guide</h2>
            <p className="text-[11px] text-slate-500">Permissions are enforced by the server, not just the interface</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          {guide.map((entry) => (
            <div key={entry.role} className="p-6">
              <p className="font-mono text-[10px] font-bold tracking-wider text-teal-700">{entry.role}</p>
              <p className="text-sm font-bold text-navy-900 mt-2">{entry.title}</p>
              <p className="text-[11px] text-slate-500 mt-1.5">{entry.detail}</p>
              {user.role === entry.role && (
                <p className="mt-4 inline-flex px-2 py-1 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                  Your current role
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-navy-200 bg-navy-50 px-6 py-5">
        <div className="flex items-center gap-3">
          <LifeBuoy className="w-5 h-5 text-teal-700" />
          <div>
            <p className="text-sm font-bold text-navy-900">Need assistance?</p>
            <p className="text-[11px] text-slate-600">
              Contact your warehouse manager or the system administrator for access changes.
            </p>
          </div>
        </div>
        <p className="text-[10px] text-slate-500">
          Meridian Logistics Group · Internal operations documentation · {new Date().getFullYear()}
        </p>
      </section>
    </div>
  );
}
