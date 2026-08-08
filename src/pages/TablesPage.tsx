import { useEffect, useState, type DragEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  collection,
  addDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  deleteDoc,
  deleteField,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Plus,
  Users,
  Trash2,
  LayoutGrid,
  AlertCircle,
  Loader2,
  GripVertical,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import TableFormModal from '../components/TableFormModal';
import { tierAtLeast, TIER_LABELS } from '../types/tier';
import type { GuestDoc } from '../types/guest';
import type { TableDoc, TableFormData } from '../types/table';

export default function TablesPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();

  const [eventTitle, setEventTitle] = useState('');
  const [tables, setTables] = useState<TableDoc[]>([]);
  const [guests, setGuests] = useState<GuestDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tierBlocked, setTierBlocked] = useState(false);

  const [isTableModalOpen, setIsTableModalOpen] = useState(false);
  const [tableSubmitting, setTableSubmitting] = useState(false);
  const [tableError, setTableError] = useState('');

  const [dragOverZone, setDragOverZone] = useState<string | null>(null);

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
        if (!tierAtLeast(eventSnap.data()?.tier, 'medio')) {
          if (!cancelled) setTierBlocked(true);
          return;
        }
        if (!cancelled) setEventTitle(eventSnap.data()?.title ?? 'Evento');

        // Firestore requiere que las consultas de lista incluyan un filtro que
        // coincida con la condición de las reglas (resource.data.ownerId); una
        // consulta sin filtro se rechaza aunque todos los documentos sean del dueño.
        const [tablesSnap, guestsSnap] = await Promise.all([
          getDocs(query(collection(db, 'events', id, 'tables'), where('ownerId', '==', uid))),
          getDocs(query(collection(db, 'events', id, 'guests'), where('ownerId', '==', uid))),
        ]);

        if (!cancelled) {
          setTables(tablesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TableDoc)));
          setGuests(guestsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as GuestDoc)));
        }
      } catch (err) {
        console.error('Error al cargar mesas:', err);
        if (!cancelled) setLoadError('No se pudo cargar la información de mesas. Intenta de nuevo.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchData(user.uid, eventId);
    return () => {
      cancelled = true;
    };
  }, [user, eventId]);

  async function handleCreateTable(formData: TableFormData) {
    if (!user || !eventId) return;
    setTableSubmitting(true);
    setTableError('');
    try {
      const docRef = await addDoc(collection(db, 'events', eventId, 'tables'), {
        name: formData.name,
        capacity: formData.capacity,
        eventId,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });

      setTables((prev) => [
        ...prev,
        { id: docRef.id, name: formData.name, capacity: formData.capacity, eventId, ownerId: user.uid },
      ]);
      setIsTableModalOpen(false);
    } catch (err) {
      console.error('Error al crear mesa:', err);
      setTableError('No se pudo crear la mesa. Intenta de nuevo.');
    } finally {
      setTableSubmitting(false);
    }
  }

  async function handleDeleteTable(tableId: string) {
    if (!eventId) return;
    if (!window.confirm('¿Eliminar esta mesa? Los invitados asignados quedarán sin mesa.')) return;

    try {
      const guestsInTable = guests.filter((g) => g.tableId === tableId);
      await Promise.all(
        guestsInTable.map((g) =>
          updateDoc(doc(db, 'events', eventId, 'guests', g.id), { tableId: deleteField() })
        )
      );
      await deleteDoc(doc(db, 'events', eventId, 'tables', tableId));

      setGuests((prev) => prev.map((g) => (g.tableId === tableId ? { ...g, tableId: undefined } : g)));
      setTables((prev) => prev.filter((t) => t.id !== tableId));
    } catch (err) {
      console.error('Error al eliminar mesa:', err);
      setLoadError('No se pudo eliminar la mesa. Intenta de nuevo.');
    }
  }

  async function assignGuestToTable(guestId: string, tableId: string | null) {
    if (!eventId) return;
    const guest = guests.find((g) => g.id === guestId);
    if (!guest || guest.tableId === (tableId ?? undefined)) return;

    // Actualización optimista: se refleja al instante en la UI.
    setGuests((prev) => prev.map((g) => (g.id === guestId ? { ...g, tableId: tableId ?? undefined } : g)));

    try {
      await updateDoc(
        doc(db, 'events', eventId, 'guests', guestId),
        tableId ? { tableId } : { tableId: deleteField() }
      );
    } catch (err) {
      console.error('Error al asignar mesa:', err);
      setGuests((prev) => prev.map((g) => (g.id === guestId ? { ...g, tableId: guest.tableId } : g)));
      setLoadError('No se pudo actualizar la asignación. Intenta de nuevo.');
    }
  }

  function handleDrop(e: DragEvent, tableId: string | null) {
    e.preventDefault();
    setDragOverZone(null);
    const guestId = e.dataTransfer.getData('text/plain');
    if (guestId) assignGuestToTable(guestId, tableId);
  }

  const unassignedGuests = guests.filter((g) => !g.tableId || !tables.some((t) => t.id === g.tableId));

  if (tierBlocked) {
    return (
      <div>
        <Link
          to={`/events/${eventId}/guests`}
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300 mb-4 transition-colors"
        >
          <ArrowLeft size={16} />
          Volver a invitados
        </Link>
        <div className="flex items-center gap-2 p-3 bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-lg text-sm">
          <AlertCircle size={18} />
          Mesas está disponible en el plan {TIER_LABELS.medio} o superior.
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link
        to={`/events/${eventId}/guests`}
        className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300 mb-4 transition-colors"
      >
        <ArrowLeft size={16} />
        Volver a invitados
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-50">{eventTitle || 'Mesas'}</h1>
          <p className="text-zinc-500 text-sm">Asignación de mesas — arrastra a un invitado o usa el selector</p>
        </div>
        <button
          onClick={() => {
            setTableError('');
            setIsTableModalOpen(true);
          }}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md transition-colors font-medium shadow-sm shadow-indigo-950/50"
        >
          <Plus size={18} />
          Nueva mesa
        </button>
      </div>

      {loadError && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
          <AlertCircle size={18} />
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-24 text-zinc-500">
          <Loader2 className="animate-spin mr-2" size={20} />
          Cargando mesas...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverZone('unassigned');
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={(e) => handleDrop(e, null)}
            className={`bg-zinc-900 border rounded-lg p-4 h-fit transition-colors ${
              dragOverZone === 'unassigned' ? 'border-indigo-500' : 'border-zinc-800'
            }`}
          >
            <h2 className="text-sm font-semibold text-zinc-300 mb-3 flex items-center gap-2">
              <Users size={16} />
              Sin mesa ({unassignedGuests.length})
            </h2>
            <div className="space-y-2">
              {unassignedGuests.length === 0 ? (
                <p className="text-xs text-zinc-500">Todos los invitados tienen mesa asignada.</p>
              ) : (
                unassignedGuests.map((guest) => (
                  <GuestChip key={guest.id} guest={guest} tables={tables} onAssign={assignGuestToTable} />
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 content-start">
            {tables.length === 0 ? (
              <div className="sm:col-span-2 xl:col-span-3 bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                  <LayoutGrid size={22} className="text-indigo-400" />
                </div>
                <p className="text-zinc-300 font-medium mb-1">Aún no tienes mesas creadas.</p>
                <p className="text-zinc-500 text-sm mb-6">Crea tu primera mesa para empezar a distribuir invitados.</p>
                <button
                  onClick={() => setIsTableModalOpen(true)}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md transition-colors font-medium"
                >
                  <Plus size={18} />
                  Crear mesa
                </button>
              </div>
            ) : (
              tables.map((table) => {
                const guestsAtTable = guests.filter((g) => g.tableId === table.id);
                const passesUsed = guestsAtTable.reduce((sum, g) => sum + (g.passesAssigned || 0), 0);
                const isOverCapacity = passesUsed > table.capacity;

                return (
                  <div
                    key={table.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverZone(table.id);
                    }}
                    onDragLeave={() => setDragOverZone(null)}
                    onDrop={(e) => handleDrop(e, table.id)}
                    className={`bg-zinc-900 border rounded-lg p-4 flex flex-col gap-3 transition-colors ${
                      dragOverZone === table.id ? 'border-indigo-500' : 'border-zinc-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-zinc-50 font-semibold">{table.name}</h3>
                      <button
                        onClick={() => handleDeleteTable(table.id)}
                        aria-label={`Eliminar ${table.name}`}
                        className="text-zinc-600 hover:text-red-400 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <span
                      className={`self-start text-xs font-medium px-2 py-1 rounded-full border ${
                        isOverCapacity
                          ? 'bg-red-500/10 text-red-400 border-red-500/20'
                          : 'bg-zinc-800 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {passesUsed} / {table.capacity} pases
                    </span>

                    <div className="space-y-2 min-h-[2rem]">
                      {guestsAtTable.length === 0 ? (
                        <p className="text-xs text-zinc-600 italic">Arrastra invitados aquí</p>
                      ) : (
                        guestsAtTable.map((guest) => (
                          <GuestChip key={guest.id} guest={guest} tables={tables} onAssign={assignGuestToTable} />
                        ))
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <TableFormModal
        open={isTableModalOpen}
        onClose={() => setIsTableModalOpen(false)}
        onSubmit={handleCreateTable}
        submitting={tableSubmitting}
        error={tableError}
      />
    </div>
  );
}

interface GuestChipProps {
  guest: GuestDoc;
  tables: TableDoc[];
  onAssign: (guestId: string, tableId: string | null) => void;
}

function GuestChip({ guest, tables, onAssign }: GuestChipProps) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', guest.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      className="flex items-center gap-2 bg-zinc-800/60 border border-zinc-700 rounded-lg px-2.5 py-2 cursor-grab active:cursor-grabbing"
    >
      <GripVertical size={14} className="text-zinc-600 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-zinc-100 truncate">{guest.fullName}</p>
        <p className="text-xs text-zinc-500 truncate">
          {guest.groupName} · {guest.passesAssigned} {guest.passesAssigned === 1 ? 'pase' : 'pases'}
        </p>
      </div>
      <select
        value={guest.tableId ?? ''}
        onChange={(e) => onAssign(guest.id, e.target.value || null)}
        aria-label={`Mesa de ${guest.fullName}`}
        className="shrink-0 bg-zinc-900 border border-zinc-700 rounded-md text-xs text-zinc-300 px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-500/50"
      >
        <option value="">Sin mesa</option>
        {tables.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </div>
  );
}
