import { useEffect, useMemo, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { Loader2, AlertCircle, ShieldCheck, Users, Search, Ban, CircleCheck } from 'lucide-react';
import { functions } from '../firebase';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../context/AuthContext';

interface AdminUser {
  uid: string;
  email: string;
  role: UserRole;
  disabled: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

const callAdminListUsers = httpsCallable<void, { users: AdminUser[] }>(functions, 'adminListUsers');
const callSetUserRole = httpsCallable<{ targetUid: string; role: UserRole }, { success: boolean }>(
  functions,
  'setUserRole'
);
const callSetUserDisabled = httpsCallable<{ targetUid: string; disabled: boolean }, { success: boolean }>(
  functions,
  'adminSetUserDisabled'
);

const ROLE_BADGE_CLASS: Record<UserRole, string> = {
  organizer: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
  staff: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  admin: 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 border-amber-500/40',
};

export default function AdminUsersPage() {
  const { user: currentUser, role } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [pendingUid, setPendingUid] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (role === 'admin') loadUsers();
  }, [role]);

  async function loadUsers() {
    setLoading(true);
    setLoadError('');
    try {
      const result = await callAdminListUsers();
      const data = [...result.data.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setUsers(data);
    } catch (err) {
      console.error('Error al cargar usuarios:', err);
      setLoadError('No se pudo cargar la lista de usuarios. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRoleChange(targetUid: string, role: UserRole) {
    setActionError('');
    setPendingUid(targetUid);
    try {
      await callSetUserRole({ targetUid, role });
      setUsers((prev) => prev.map((u) => (u.uid === targetUid ? { ...u, role } : u)));
    } catch (err) {
      console.error('Error al cambiar el rol:', err);
      setActionError('No se pudo cambiar el rol. Intenta de nuevo.');
    } finally {
      setPendingUid('');
    }
  }

  async function handleToggleDisabled(targetUser: AdminUser) {
    const nextDisabled = !targetUser.disabled;
    const confirmed = window.confirm(
      nextDisabled
        ? `¿Deshabilitar el acceso de ${targetUser.email}? No podrá iniciar sesión hasta que lo vuelvas a habilitar.`
        : `¿Habilitar de nuevo el acceso de ${targetUser.email}?`
    );
    if (!confirmed) return;

    setActionError('');
    setPendingUid(targetUser.uid);
    try {
      await callSetUserDisabled({ targetUid: targetUser.uid, disabled: nextDisabled });
      setUsers((prev) => prev.map((u) => (u.uid === targetUser.uid ? { ...u, disabled: nextDisabled } : u)));
    } catch (err) {
      console.error('Error al cambiar el acceso:', err);
      setActionError('No se pudo actualizar el acceso. Intenta de nuevo.');
    } finally {
      setPendingUid('');
    }
  }

  const counts = useMemo(() => {
    return users.reduce(
      (acc, u) => {
        acc.total++;
        acc[u.role]++;
        if (u.disabled) acc.disabled++;
        return acc;
      },
      { total: 0, organizer: 0, staff: 0, admin: 0, disabled: 0 }
    );
  }, [users]);

  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch = term === '' || u.email.toLowerCase().includes(term);
    return matchesRole && matchesSearch;
  });

  if (role !== 'admin') {
    return (
      <div className="max-w-md mx-auto text-center py-16">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-800 border border-zinc-700">
          <ShieldCheck size={22} className="text-zinc-500" />
        </div>
        <h1 className="text-xl font-bold text-zinc-50 mb-1">Panel de administración</h1>
        <p className="text-zinc-500 text-sm">
          No tienes acceso a esta sección. Pídele a un administrador que te dé acceso desde aquí mismo.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-1">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500">
          <ShieldCheck size={16} className="text-zinc-950" />
        </div>
        <h1 className="text-2xl font-bold text-zinc-50">Panel de administración</h1>
      </div>
      <p className="text-zinc-500 text-sm mb-6">Usuarios registrados y sus roles</p>

      {loadError && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
          <AlertCircle size={18} />
          {loadError}
        </div>
      )}
      {actionError && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
          <AlertCircle size={18} />
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-24 text-zinc-500">
          <Loader2 className="animate-spin mr-2" size={20} />
          Cargando usuarios...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4 mb-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 sm:p-4">
              <div className="flex items-center gap-2 text-zinc-500 text-xs mb-1">
                <Users size={14} />
                Total
              </div>
              <p className="text-xl font-semibold text-zinc-50">{counts.total}</p>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 sm:p-4">
              <div className="text-zinc-500 text-xs mb-1">Organizadores</div>
              <p className="text-xl font-semibold text-zinc-50">{counts.organizer}</p>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 sm:p-4">
              <div className="text-zinc-500 text-xs mb-1">Staff</div>
              <p className="text-xl font-semibold text-zinc-50">{counts.staff}</p>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 sm:p-4">
              <div className="text-zinc-500 text-xs mb-1">Admins</div>
              <p className="text-xl font-semibold text-zinc-50">{counts.admin}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 mb-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por correo..."
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 transition-colors"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 transition-colors"
            >
              <option value="all">Todos los roles</option>
              <option value="organizer">Organizador</option>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead className="bg-zinc-800/60 text-zinc-400">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Correo</th>
                    <th className="text-left px-4 py-3 font-medium">Rol</th>
                    <th className="text-left px-4 py-3 font-medium">Estado</th>
                    <th className="text-left px-4 py-3 font-medium">Registrado</th>
                    <th className="text-left px-4 py-3 font-medium">Último acceso</th>
                    <th className="text-right px-4 py-3 font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isSelf = u.uid === currentUser?.uid;
                    const busy = pendingUid === u.uid;
                    return (
                      <tr key={u.uid} className="border-t border-zinc-800 text-zinc-300 hover:bg-zinc-800/30 transition-colors">
                        <td className="px-4 py-3 text-zinc-100 font-medium">
                          {u.email}
                          {isSelf && <span className="ml-2 text-xs text-zinc-500">(tú)</span>}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            disabled={busy || isSelf}
                            onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                            className={`text-xs font-medium px-2 py-1 rounded-full border bg-transparent disabled:opacity-60 disabled:cursor-not-allowed ${ROLE_BADGE_CLASS[u.role]}`}
                          >
                            <option value="organizer" className="bg-zinc-900 text-zinc-100">
                              Organizador
                            </option>
                            <option value="staff" className="bg-zinc-900 text-zinc-100">
                              Staff
                            </option>
                            <option value="admin" className="bg-zinc-900 text-zinc-100">
                              Admin
                            </option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          {u.disabled ? (
                            <span className="inline-flex items-center gap-1 text-xs text-red-400">
                              <Ban size={13} />
                              Deshabilitado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                              <CircleCheck size={13} />
                              Activo
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-zinc-400">{formatDate(u.createdAt)}</td>
                        <td className="px-4 py-3 text-zinc-400">
                          {u.lastSignInAt ? formatDate(u.lastSignInAt) : 'Nunca'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleToggleDisabled(u)}
                            disabled={busy || isSelf}
                            className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                              u.disabled
                                ? 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
                                : 'border-red-500/30 text-red-400 hover:bg-red-500/10'
                            }`}
                          >
                            {busy ? <Loader2 size={13} className="animate-spin" /> : null}
                            {u.disabled ? 'Habilitar' : 'Deshabilitar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredUsers.length === 0 && (
              <div className="p-8 text-center text-zinc-500 text-sm">No hay usuarios que coincidan con la búsqueda.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}
