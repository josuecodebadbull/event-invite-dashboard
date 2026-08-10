import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  collection,
  addDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Plus,
  Upload,
  Search,
  Users,
  Ticket,
  AlertCircle,
  Loader2,
  UserPlus,
  LayoutGrid,
  Link2,
  Check,
  ScanLine,
  UsersRound,
  Sparkles,
  Camera,
  Wand2,
  Pencil,
  Lock,
  MoreHorizontal,
} from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase';
import { useAuth } from '../context/AuthContext';
import GuestFormModal from '../components/GuestFormModal';
import GuestImportModal from '../components/GuestImportModal';
import StaffModal from '../components/StaffModal';
import AskAssistantModal from '../components/AskAssistantModal';
import { generateInviteCode, inviteUrl } from '../utils/inviteCode';
import { tierAtLeast, TIER_BADGE_CLASS, TIER_LABELS, type EventTier } from '../types/tier';
import type { GuestDoc, GuestFormData, RsvpStatus } from '../types/guest';

const STATUS_LABEL: Record<RsvpStatus, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  declined: 'Rechazado',
};

const STATUS_BADGE_CLASS: Record<RsvpStatus, string> = {
  pending: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  confirmed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  declined: 'bg-red-500/10 text-red-400 border-red-500/20',
};

const FIRESTORE_BATCH_LIMIT = 450; // margen bajo el límite real de 500 por batch

const callAdminSetEventTier = httpsCallable<{ eventId: string; tier: EventTier }, { success: boolean }>(
  functions,
  'adminSetEventTier'
);

interface MoreMenuAction {
  key: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  locked: boolean;
  requiredLabel?: string;
  to?: string;
  onClick?: () => void;
  premium?: boolean;
}

// Agrupa las acciones secundarias (todo lo que no es "agregar/importar
// invitados") en un menú desplegable: con 6+ botones sueltos, el encabezado
// se sentía amontonado, sobre todo en escritorio.
function MoreActionsMenu({ actions }: { actions: MoreMenuAction[] }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 border border-zinc-700 text-zinc-300 hover:bg-zinc-800 px-3 sm:px-4 py-2 rounded-md transition-colors font-medium"
      >
        <MoreHorizontal size={18} />
        <span className="hidden sm:inline">Más</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl shadow-black/40 py-1.5 z-20"
        >
          {actions.map((action) => {
            const Icon = action.icon;
            if (action.locked) {
              return (
                <div
                  key={action.key}
                  title={`Disponible en el plan ${action.requiredLabel} o superior`}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-600 cursor-not-allowed"
                >
                  <Lock size={16} />
                  {action.label}
                </div>
              );
            }
            const itemClass = `flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
              action.premium ? 'text-amber-300 hover:bg-amber-500/10' : 'text-zinc-200 hover:bg-zinc-800'
            }`;
            if (action.to) {
              return (
                <Link key={action.key} to={action.to} role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                  <Icon size={16} />
                  {action.label}
                </Link>
              );
            }
            return (
              <button
                key={action.key}
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  action.onClick?.();
                }}
                className={`w-full text-left ${itemClass}`}
              >
                <Icon size={16} />
                {action.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function GuestsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, role } = useAuth();

  const [eventTitle, setEventTitle] = useState('');
  const [eventTier, setEventTier] = useState<EventTier | undefined>(undefined);
  const [tierChanging, setTierChanging] = useState(false);
  const [guests, setGuests] = useState<GuestDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RsvpStatus>('all');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState('');

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importSubmitting, setImportSubmitting] = useState(false);
  const [importError, setImportError] = useState('');

  const [copiedGuestId, setCopiedGuestId] = useState('');
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [isAskModalOpen, setIsAskModalOpen] = useState(false);

  useEffect(() => {
    if (!user || !eventId) return;

    let cancelled = false;

    async function fetchData(uid: string, id: string) {
      setLoading(true);
      setLoadError('');
      try {
        const eventSnap = await getDoc(doc(db, 'events', id));
        if (!eventSnap.exists() || eventSnap.data()?.ownerId !== uid) {
          if (!cancelled) setLoadError('No tienes acceso a este evento.');
          return;
        }
        if (!cancelled) {
          setEventTitle(eventSnap.data()?.title ?? 'Evento');
          setEventTier(eventSnap.data()?.tier as EventTier | undefined);
        }

        // Firestore requiere que las consultas de lista incluyan un filtro que
        // coincida con la condición de las reglas (resource.data.ownerId); una
        // consulta sin filtro se rechaza aunque todos los documentos sean del dueño.
        const guestsQuery = query(collection(db, 'events', id, 'guests'), where('ownerId', '==', uid));
        const guestsSnap = await getDocs(guestsQuery);
        const data = guestsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as GuestDoc));
        if (!cancelled) setGuests(data);
      } catch (err) {
        console.error('Error al cargar invitados:', err);
        if (!cancelled) setLoadError('No se pudieron cargar los invitados. Intenta de nuevo.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchData(user.uid, eventId);
    return () => {
      cancelled = true;
    };
  }, [user, eventId]);

  async function handleAddGuest(formData: GuestFormData) {
    if (!user || !eventId) return;
    setAddSubmitting(true);
    setAddError('');
    try {
      const inviteCode = generateInviteCode();
      const docRef = await addDoc(collection(db, 'events', eventId, 'guests'), {
        ...formData,
        passesUsed: 0,
        rsvpStatus: 'pending',
        eventId,
        ownerId: user.uid,
        inviteCode,
        createdAt: serverTimestamp(),
      });

      const newGuest: GuestDoc = {
        id: docRef.id,
        ...formData,
        passesUsed: 0,
        rsvpStatus: 'pending',
        eventId,
        ownerId: user.uid,
        inviteCode,
      };
      setGuests((prev) => [newGuest, ...prev]);
      setIsAddModalOpen(false);
    } catch (err) {
      console.error('Error al agregar invitado:', err);
      setAddError('No se pudo agregar el invitado. Intenta de nuevo.');
    } finally {
      setAddSubmitting(false);
    }
  }

  async function handleImportGuests(guestsData: GuestFormData[]) {
    if (!user || !eventId) return;
    setImportSubmitting(true);
    setImportError('');
    try {
      const newGuests: GuestDoc[] = [];

      for (let i = 0; i < guestsData.length; i += FIRESTORE_BATCH_LIMIT) {
        const chunk = guestsData.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = writeBatch(db);
        const refs = chunk.map(() => doc(collection(db, 'events', eventId, 'guests')));
        const codes = chunk.map(() => generateInviteCode());

        chunk.forEach((g, idx) => {
          batch.set(refs[idx], {
            ...g,
            passesUsed: 0,
            rsvpStatus: 'pending',
            eventId,
            ownerId: user.uid,
            inviteCode: codes[idx],
            createdAt: serverTimestamp(),
          });
        });

        await batch.commit();

        chunk.forEach((g, idx) => {
          newGuests.push({
            id: refs[idx].id,
            ...g,
            passesUsed: 0,
            rsvpStatus: 'pending',
            eventId,
            ownerId: user.uid,
            inviteCode: codes[idx],
          });
        });
      }

      setGuests((prev) => [...newGuests, ...prev]);
      setIsImportModalOpen(false);
    } catch (err) {
      console.error('Error al importar invitados:', err);
      setImportError('No se pudo completar la importación. Intenta de nuevo.');
    } finally {
      setImportSubmitting(false);
    }
  }

  const filteredGuests = guests.filter((g) => {
    const matchesStatus = statusFilter === 'all' || g.rsvpStatus === statusFilter;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      term === '' ||
      g.fullName.toLowerCase().includes(term) ||
      g.groupName.toLowerCase().includes(term) ||
      g.phone.includes(term);
    return matchesStatus && matchesSearch;
  });

  const totalPasses = guests.reduce((sum, g) => sum + (g.passesAssigned || 0), 0);
  const confirmedCount = guests.filter((g) => g.rsvpStatus === 'confirmed').length;

  async function handleCopyInvite(guest: GuestDoc) {
    if (!eventId || !guest.inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteUrl(eventId, guest.inviteCode));
      setCopiedGuestId(guest.id);
      setTimeout(() => setCopiedGuestId(''), 2000);
    } catch (err) {
      console.error('Error al copiar el enlace:', err);
    }
  }

  async function handleTierChange(tier: EventTier) {
    if (!eventId || tier === eventTier) return;
    setTierChanging(true);
    try {
      await callAdminSetEventTier({ eventId, tier });
      setEventTier(tier);
    } catch (err) {
      console.error('Error al cambiar el plan del evento:', err);
      setLoadError('No se pudo cambiar el plan. Intenta de nuevo.');
    } finally {
      setTierChanging(false);
    }
  }

  return (
    <div>
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300 mb-4 transition-colors">
        <ArrowLeft size={16} />
        Volver a mis eventos
      </Link>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-zinc-50">{eventTitle || 'Invitados'}</h1>
            {role === 'admin' ? (
              <select
                value={eventTier ?? 'basico'}
                disabled={tierChanging}
                onChange={(e) => handleTierChange(e.target.value as EventTier)}
                title="Solo tú (admin) puedes cambiar el plan directamente, sin pasar por el pago"
                className={`text-xs font-medium pl-2 pr-1 py-1 rounded-full border bg-transparent disabled:opacity-60 ${TIER_BADGE_CLASS[eventTier ?? 'basico']}`}
              >
                <option value="basico" className="bg-zinc-900 text-zinc-100">
                  Plan Básico
                </option>
                <option value="medio" className="bg-zinc-900 text-zinc-100">
                  Plan Medio
                </option>
                <option value="premium" className="bg-zinc-900 text-zinc-100">
                  Plan Premium
                </option>
              </select>
            ) : (
              eventTier && (
                <span
                  className={`text-xs font-medium px-2 py-1 rounded-full border ${TIER_BADGE_CLASS[eventTier]}`}
                >
                  Plan {TIER_LABELS[eventTier]}
                </span>
              )
            )}
          </div>
          <p className="text-zinc-500 text-sm">Gestión de invitados</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={`/events/${eventId}/scan`}
            aria-label="Escanear"
            className="flex items-center gap-2 border border-zinc-700 text-zinc-300 hover:bg-zinc-800 px-3 sm:px-4 py-2 rounded-md transition-colors font-medium"
          >
            <ScanLine size={18} />
            <span className="hidden sm:inline">Escanear</span>
          </Link>

          <MoreActionsMenu
            actions={[
              {
                key: 'ask',
                label: 'Preguntar a la IA',
                icon: Sparkles,
                locked: !tierAtLeast(eventTier, 'medio'),
                requiredLabel: TIER_LABELS.medio,
                onClick: () => setIsAskModalOpen(true),
              },
              {
                key: 'edit',
                label: 'Editar con IA',
                icon: Pencil,
                locked: !tierAtLeast(eventTier, 'medio'),
                requiredLabel: TIER_LABELS.medio,
                to: `/events/${eventId}/edit`,
              },
              {
                key: 'design',
                label: 'Diseño Premium (IA)',
                icon: Wand2,
                locked: !tierAtLeast(eventTier, 'premium'),
                requiredLabel: TIER_LABELS.premium,
                to: `/events/${eventId}/design`,
                premium: true,
              },
              {
                key: 'tables',
                label: 'Mesas',
                icon: LayoutGrid,
                locked: !tierAtLeast(eventTier, 'medio'),
                requiredLabel: TIER_LABELS.medio,
                to: `/events/${eventId}/tables`,
              },
              {
                key: 'gallery',
                label: 'Galería',
                icon: Camera,
                locked: !tierAtLeast(eventTier, 'medio'),
                requiredLabel: TIER_LABELS.medio,
                to: `/events/${eventId}/gallery`,
              },
              {
                key: 'staff',
                label: 'Personal',
                icon: UsersRound,
                locked: false,
                onClick: () => setIsStaffModalOpen(true),
              },
              {
                key: 'import',
                label: 'Importar CSV',
                icon: Upload,
                locked: false,
                onClick: () => {
                  setImportError('');
                  setIsImportModalOpen(true);
                },
              },
            ]}
          />

          <button
            onClick={() => {
              setAddError('');
              setIsAddModalOpen(true);
            }}
            aria-label="Agregar invitado"
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-3 sm:px-4 py-2 rounded-md transition-colors font-medium shadow-sm shadow-indigo-950/50"
          >
            <Plus size={18} />
            <span className="hidden sm:inline">Agregar invitado</span>
          </button>
        </div>
      </div>

      {!loading && guests.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 sm:p-4">
            <div className="flex items-center gap-2 text-zinc-500 text-xs mb-1">
              <Users size={14} />
              Invitados
            </div>
            <p className="text-xl font-semibold text-zinc-50">{guests.length}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 sm:p-4">
            <div className="flex items-center gap-2 text-zinc-500 text-xs mb-1">
              <Ticket size={14} />
              Pases totales
            </div>
            <p className="text-xl font-semibold text-zinc-50">{totalPasses}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 sm:p-4">
            <div className="flex items-center gap-2 text-zinc-500 text-xs mb-1">
              <UserPlus size={14} />
              Confirmados
            </div>
            <p className="text-xl font-semibold text-zinc-50">{confirmedCount}</p>
          </div>
        </div>
      )}

      {loadError && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
          <AlertCircle size={18} />
          {loadError}
        </div>
      )}

      {!loading && guests.length > 0 && (
        <div className="flex flex-wrap gap-3 mb-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nombre, grupo o teléfono..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | RsvpStatus)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
          >
            <option value="all">Todos los estados</option>
            <option value="pending">Pendiente</option>
            <option value="confirmed">Confirmado</option>
            <option value="declined">Rechazado</option>
          </select>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-24 text-zinc-500">
          <Loader2 className="animate-spin mr-2" size={20} />
          Cargando invitados...
        </div>
      ) : guests.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
            <Users size={22} className="text-indigo-400" />
          </div>
          <p className="text-zinc-300 font-medium mb-1">Aún no tienes invitados registrados.</p>
          <p className="text-zinc-500 text-sm mb-6">
            Agrégalos uno por uno o importa tu lista completa desde un CSV.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-2 border border-zinc-700 text-zinc-300 hover:bg-zinc-800 px-4 py-2 rounded-md transition-colors font-medium"
            >
              <Upload size={18} />
              Importar CSV
            </button>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md transition-colors font-medium"
            >
              <Plus size={18} />
              Agregar invitado
            </button>
          </div>
        </div>
      ) : filteredGuests.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center text-zinc-500">
          No hay invitados que coincidan con tu búsqueda.
        </div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead className="bg-zinc-800/60 text-zinc-400">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Nombre</th>
                  <th className="text-left px-4 py-3 font-medium">Teléfono</th>
                  <th className="text-left px-4 py-3 font-medium">Grupo</th>
                  <th className="text-left px-4 py-3 font-medium">Pases</th>
                  <th className="text-left px-4 py-3 font-medium">Estado</th>
                  <th className="text-left px-4 py-3 font-medium">Invitación</th>
                </tr>
              </thead>
              <tbody>
                {filteredGuests.map((guest) => (
                  <tr key={guest.id} className="border-t border-zinc-800 text-zinc-300 hover:bg-zinc-800/30 transition-colors">
                    <td className="px-4 py-3 text-zinc-100 font-medium">{guest.fullName}</td>
                    <td className="px-4 py-3">{guest.phone}</td>
                    <td className="px-4 py-3">{guest.groupName}</td>
                    <td className="px-4 py-3">
                      {guest.passesUsed > 0 ? (
                        <span className={guest.passesUsed >= guest.passesAssigned ? 'text-emerald-400' : 'text-zinc-300'}>
                          {guest.passesUsed}/{guest.passesAssigned}
                        </span>
                      ) : (
                        guest.passesAssigned
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium px-2 py-1 rounded-full border ${STATUS_BADGE_CLASS[guest.rsvpStatus]}`}
                      >
                        {STATUS_LABEL[guest.rsvpStatus]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {guest.inviteCode ? (
                        <button
                          onClick={() => handleCopyInvite(guest)}
                          className="inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
                        >
                          {copiedGuestId === guest.id ? (
                            <>
                              <Check size={14} />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Link2 size={14} />
                              Copiar enlace
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-zinc-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <GuestFormModal
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleAddGuest}
        submitting={addSubmitting}
        error={addError}
      />

      <GuestImportModal
        open={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportGuests}
        submitting={importSubmitting}
        error={importError}
      />

      {eventId && (
        <>
          <StaffModal open={isStaffModalOpen} onClose={() => setIsStaffModalOpen(false)} eventId={eventId} />
          <AskAssistantModal open={isAskModalOpen} onClose={() => setIsAskModalOpen(false)} eventId={eventId} />
        </>
      )}
    </div>
  );
}
