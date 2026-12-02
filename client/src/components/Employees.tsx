import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, ShieldCheck, Users } from 'lucide-react';
import { apiFetch, formatDate, formatDateTime } from '../lib/api';
import { useTable } from '../lib/useTable';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  Pagination,
  RoleBadge,
  SortHeader,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './ui';
import type { Employee, EmployeeActivity, Role, User, Warehouse } from '../types';

interface EmployeesProps {
  user: User;
  selectedWarehouse: string;
  warehouses: Warehouse[];
}

interface EmployeeRow {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  warehouse: string;
  createdAt: string;
  raw: Employee;
}

const permissionMatrix: { role: Role; title: string; items: string[] }[] = [
  {
    role: 'ADMIN',
    title: 'Full system control',
    items: ['Manage warehouses & staff', 'Change roles and permissions', 'All reports and settings'],
  },
  {
    role: 'MANAGER',
    title: 'Operational oversight',
    items: ['Dashboard & reports', 'Register products', 'View employees in their warehouse'],
  },
  {
    role: 'EMPLOYEE',
    title: 'Day-to-day operations',
    items: ['Register & update shipments', 'Adjust inventory stock', 'No management reports or settings'],
  },
];

export function Employees({ user, selectedWarehouse, warehouses }: EmployeesProps) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [activity, setActivity] = useState<EmployeeActivity[]>([]);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('EMPLOYEE');
  const [warehouseId, setWarehouseId] = useState(user.warehouseId);

  const rows = useMemo<EmployeeRow[]>(
    () =>
      employees.map((employee) => ({
        id: employee.id,
        fullName: employee.fullName,
        email: employee.email,
        role: employee.role,
        warehouse: employee.warehouse?.name ?? '—',
        createdAt: employee.createdAt,
        raw: employee,
      })),
    [employees],
  );

  const table = useTable(rows, 'fullName', 8);
  const activityTable = useTable(activity, 'actions', 6);

  const fetchData = useCallback(async () => {
    try {
      const [employeeData, activityData] = await Promise.all([
        apiFetch<Employee[]>('/api/employees'),
        apiFetch<EmployeeActivity[]>(`/api/employees/activity?warehouseId=${encodeURIComponent(selectedWarehouse)}`),
      ]);
      setEmployees(employeeData);
      setActivity(activityData);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load employee data');
    }
  }, [selectedWarehouse]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    setFullName('');
    setEmail('');
    setPassword('');
    setRole('EMPLOYEE');
    setWarehouseId(user.warehouseId);
    setError('');
    setShowCreate(true);
  };

  const openEdit = (employee: Employee) => {
    setFullName(employee.fullName);
    setRole(employee.role);
    setWarehouseId(employee.warehouseId);
    setError('');
    setEditing(employee);
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch<Employee>('/api/employees', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, password, role, warehouseId }),
      });
      setShowCreate(false);
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create employee');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch<Employee>(`/api/employees/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fullName, role, warehouseId }),
      });
      setEditing(null);
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update employee');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 bg-slate-50/60 min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Employees & Access</h1>
          <p className="text-xs text-slate-500 mt-1">Manage staff accounts, roles and operational activity.</p>
        </div>
        {user.role === 'ADMIN' && (
          <button type="button" onClick={openCreate} className={primaryButtonClass}>
            <Plus className="w-4 h-4" /> Add Employee
          </button>
        )}
      </div>

      {error && !showCreate && !editing && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {permissionMatrix.map((entry) => (
          <div key={entry.role} className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <RoleBadge role={entry.role} />
              <ShieldCheck className="w-4 h-4 text-slate-300" />
            </div>
            <p className="text-xs font-bold text-slate-800 mb-2">{entry.title}</p>
            <ul className="space-y-1.5">
              {entry.items.map((item) => (
                <li key={item} className="flex items-start gap-2 text-[11px] text-slate-600">
                  <span className="w-1.5 h-1.5 rounded-full bg-navy-600 mt-1.5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-navy-700" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Registered employees</h2>
            <p className="text-[11px] text-slate-500">{employees.length} accounts in scope</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[700px]">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <SortHeader label="Name" columnKey="fullName" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} className="px-6" />
                <SortHeader label="Email" columnKey="email" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <SortHeader label="Role" columnKey="role" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <SortHeader label="Warehouse" columnKey="warehouse" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                <SortHeader label="Created" columnKey="createdAt" sortKey={table.sortKey} direction={table.sortDir} onSort={table.toggleSort} />
                {user.role === 'ADMIN' && <th className="py-3 px-4 text-right">Access</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table.paged.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/60">
                  <td className="py-3.5 px-6 font-semibold text-slate-800">{row.fullName}</td>
                  <td className="py-3.5 px-4 text-slate-600">{row.email}</td>
                  <td className="py-3.5 px-4"><RoleBadge role={row.role} /></td>
                  <td className="py-3.5 px-4 text-slate-600">{row.warehouse}</td>
                  <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">{formatDate(row.createdAt)}</td>
                  {user.role === 'ADMIN' && (
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(row.raw)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-[11px] font-semibold"
                      >
                        Edit access
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {table.total === 0 && <EmptyState message="No employee accounts found." />}
        </div>
        <Pagination page={table.page} pageCount={table.pageCount} total={table.total} onChange={table.setPage} />
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Employee activity overview</h2>
          <p className="text-[11px] text-slate-500">Actions recorded across operations and audits.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[620px]">
            <thead className="bg-slate-50 text-slate-500 font-semibold">
              <tr>
                <SortHeader label="Employee" columnKey="name" sortKey={activityTable.sortKey} direction={activityTable.sortDir} onSort={activityTable.toggleSort} className="px-6" />
                <SortHeader label="Role" columnKey="role" sortKey={activityTable.sortKey} direction={activityTable.sortDir} onSort={activityTable.toggleSort} />
                <SortHeader label="Actions" columnKey="actions" sortKey={activityTable.sortKey} direction={activityTable.sortDir} onSort={activityTable.toggleSort} />
                <SortHeader label="Last active" columnKey="lastActive" sortKey={activityTable.sortKey} direction={activityTable.sortDir} onSort={activityTable.toggleSort} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activityTable.paged.map((entry) => (
                <tr key={entry.userId} className="hover:bg-slate-50/60">
                  <td className="py-3 px-6 font-semibold text-slate-800">{entry.name}</td>
                  <td className="py-3 px-4"><RoleBadge role={entry.role} /></td>
                  <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">{entry.actions}</td>
                  <td className="py-3 px-4 text-slate-500">{formatDateTime(entry.lastActive)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {activityTable.total === 0 && <EmptyState message="No employee activity recorded yet." />}
        </div>
        <Pagination page={activityTable.page} pageCount={activityTable.pageCount} total={activityTable.total} onChange={activityTable.setPage} />
      </section>

      {showCreate && (
        <Modal title="Add Employee" subtitle="New accounts can sign in with the password provided." onClose={() => setShowCreate(false)}>
          {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className={labelClass}>Full name</label>
              <input required value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Email address</label>
              <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Password</label>
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} placeholder="Defaults to password123" />
              </div>
              <div>
                <label className={labelClass}>Role</label>
                <select value={role} onChange={(event) => setRole(event.target.value as Role)} className={inputClass}>
                  <option value="EMPLOYEE">Employee</option>
                  <option value="MANAGER">Manager</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass}>Warehouse</label>
              <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} className={inputClass}>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className={secondaryButtonClass}>Cancel</button>
              <button type="submit" disabled={saving} className={primaryButtonClass}>{saving ? 'Creating...' : 'Create account'}</button>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title="Edit Access" subtitle="Change a user's role or assigned warehouse." onClose={() => setEditing(null)}>
          {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
          <form onSubmit={handleUpdate} className="space-y-4">
            <div>
              <label className={labelClass}>Full name</label>
              <input required value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Role & permissions</label>
              <select value={role} onChange={(event) => setRole(event.target.value as Role)} className={inputClass}>
                <option value="EMPLOYEE">Employee — shipments & inventory only</option>
                <option value="MANAGER">Manager — dashboard, reports & oversight</option>
                <option value="ADMIN">Administrator — full system control</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Warehouse</label>
              <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} className={inputClass}>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditing(null)} className={secondaryButtonClass}>Cancel</button>
              <button type="submit" disabled={saving} className={primaryButtonClass}>{saving ? 'Saving...' : 'Save changes'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
