import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  deleteDoc,
  deleteField,
  serverTimestamp,
  writeBatch,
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
  Shuffle,
  CheckCircle2,
  Crown,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import TableFormModal from '../components/TableFormModal';
import { tierAtLeast, TIER_LABELS } from '../types/tier';
import type { GuestDoc } from '../types/guest';
import type { TableDoc, TableFormData } from '../types/table';

const BATCH_LIMIT = 450; // margen bajo el límite real de 500 por batch

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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
  const [autoAssigning, setAutoAssigning] = useState(false);
  const [autoAssignMessage, setAutoAssignMessage] = useState('');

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
      const { namePrefix, quantity, capacity, isPrincipal } = formData;
      const names: string[] = [];

      if (quantity === 1) {
        names.push(namePrefix);
      } else {
        // Sigue la numeración donde se quedaron las mesas existentes con el
        // mismo nombre base, para poder crear "Mesa 6, Mesa 7..." sin chocar
        // con las que ya existen.
        const pattern = new RegExp(`^${escapeRegExp(namePrefix)} (\\d+)$`);
        const existingNumbers = tables
          .map((t) => {
            const match = pattern.exec(t.name);
            return match ? Number(match[1]) : null;
          })
          .filter((n): n is number => n !== null);
        let next = existingNumbers.length > 0 ? Math.max(...existingNumbers) + 1 : 1;
        for (let i = 0; i < quantity; i++) {
          names.push(`${namePrefix} ${next}`);
          next++;
        }
      }

      const batch = writeBatch(db);
      const newTables: TableDoc[] = names.map((name) => {
        const ref = doc(collection(db, 'events', eventId, 'tables'));
        const tableData: Omit<TableDoc, 'id'> = {
          name,
          capacity,
          eventId,
          ownerId: user.uid,
          ...(isPrincipal ? { isPrincipal: true } : {}),
        };
        batch.set(ref, { ...tableData, createdAt: serverTimestamp() });
        return { id: ref.id, ...tableData };
      });
      await batch.commit();

      setTables((prev) => [...prev, ...newTables]);
      setIsTableModalOpen(false);
    } catch (err) {
      console.error('Error al crear mesas:', err);
      setTableError('No se pudieron crear las mesas. Intenta de nuevo.');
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

  // Asigna uno o varios invitados (drag de un solo invitado, drag de un grupo
  // completo, o el selector de un chip) a la MISMA mesa en un solo batch.
  async function assignGuestsToTable(guestIds: string[], tableId: string | null) {
    if (!eventId || guestIds.length === 0) return;
    const idsToUpdate = guestIds.filter((id) => {
      const g = guests.find((g) => g.id === id);
      return g && g.tableId !== (tableId ?? undefined);
    });
    if (idsToUpdate.length === 0) return;

    const previousTableByGuest = new Map(guests.map((g) => [g.id, g.tableId]));

    // Actualización optimista: se refleja al instante en la UI.
    setGuests((prev) =>
      prev.map((g) => (idsToUpdate.includes(g.id) ? { ...g, tableId: tableId ?? undefined } : g))
    );
    setAutoAssignMessage('');

    try {
      const batch = writeBatch(db);
      idsToUpdate.forEach((id) => {
        batch.update(
          doc(db, 'events', eventId, 'guests', id),
          tableId ? { tableId } : { tableId: deleteField() }
        );
      });
      await batch.commit();
    } catch (err) {
      console.error('Error al asignar mesa:', err);
      setGuests((prev) =>
        prev.map((g) => (idsToUpdate.includes(g.id) ? { ...g, tableId: previousTableByGuest.get(g.id) } : g))
      );
      setLoadError('No se pudo actualizar la asignación. Intenta de nuevo.');
    }
  }

  function handleDrop(e: DragEvent, tableId: string | null) {
    e.preventDefault();
    setDragOverZone(null);
    const raw = e.dataTransfer.getData('text/plain');
    if (!raw) return;
    try {
      const guestIds = JSON.parse(raw);
      if (Array.isArray(guestIds) && guestIds.length > 0) {
        assignGuestsToTable(guestIds, tableId);
      }
    } catch {
      assignGuestsToTable([raw], tableId);
    }
  }

  const unassignedGuests = guests.filter((g) => !g.tableId || !tables.some((t) => t.id === g.tableId));
  const principalTable = tables.find((t) => t.isPrincipal) ?? null;
  const regularTables = tables.filter((t) => !t.isPrincipal);

  // Agrupamos por "grupo" (familia) para que la asignación sea de un jalón
  // por familia en vez de invitado por invitado — es lo que de verdad hace
  // lenta la tarea cuando hay muchos invitados.
  const unassignedGroups = useMemo(() => {
    const map = new Map<string, GuestDoc[]>();
    for (const g of unassignedGuests) {
      const key = g.groupName || g.fullName;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(g);
    }
    return Array.from(map.entries())
      .map(([groupName, groupGuests]) => ({
        groupName,
        guests: groupGuests,
        totalPasses: groupGuests.reduce((sum, g) => sum + (g.passesAssigned || 0), 0),
      }))
      .sort((a, b) => b.totalPasses - a.totalPasses);
  }, [unassignedGuests]);

  async function handleAutoAssign() {
    if (!eventId || tables.length === 0 || unassignedGroups.length === 0) return;

    const remaining = new Map(
      tables.map((t) => {
        const used = guests
          .filter((g) => g.tableId === t.id)
          .reduce((sum, g) => sum + (g.passesAssigned || 0), 0);
        return [t.id, t.capacity - used];
      })
    );

    const assignments: { guestId: string; tableId: string }[] = [];
    let unplacedCount = 0;

    for (const group of unassignedGroups) {
      const wholeTable = tables.find((t) => (remaining.get(t.id) ?? 0) >= group.totalPasses);
      if (wholeTable) {
        remaining.set(wholeTable.id, (remaining.get(wholeTable.id) ?? 0) - group.totalPasses);
        group.guests.forEach((g) => assignments.push({ guestId: g.id, tableId: wholeTable.id }));
        continue;
      }
      // El grupo completo no cabe en ninguna mesa sola: repartimos a sus
      // integrantes donde alcancen, en vez de dejar a toda la familia fuera.
      for (const guest of group.guests) {
        const passes = guest.passesAssigned || 1;
        const table = tables.find((t) => (remaining.get(t.id) ?? 0) >= passes);
        if (table) {
          remaining.set(table.id, (remaining.get(table.id) ?? 0) - passes);
          assignments.push({ guestId: guest.id, tableId: table.id });
        } else {
          unplacedCount++;
        }
      }
    }

    if (assignments.length === 0) {
      setAutoAssignMessage('No hay espacio disponible en las mesas actuales. Crea otra mesa o amplía su capacidad.');
      return;
    }

    setAutoAssigning(true);
    setLoadError('');
    setAutoAssignMessage('');
    try {
      for (let i = 0; i < assignments.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        assignments.slice(i, i + BATCH_LIMIT).forEach(({ guestId, tableId }) => {
          batch.update(doc(db, 'events', eventId, 'guests', guestId), { tableId });
        });
        await batch.commit();
      }

      const byGuestId = new Map(assignments.map((a) => [a.guestId, a.tableId]));
      setGuests((prev) => prev.map((g) => (byGuestId.has(g.id) ? { ...g, tableId: byGuestId.get(g.id) } : g)));

      setAutoAssignMessage(
        unplacedCount > 0
          ? `Se asignaron ${assignments.length} invitados. ${unplacedCount} no cupieron en ninguna mesa — agrega más mesas o capacidad.`
          : `Se asignaron ${assignments.length} invitados a sus mesas.`
      );
    } catch (err) {
      console.error('Error al asignar automáticamente:', err);
      setLoadError('No se pudo completar la asignación automática. Intenta de nuevo.');
    } finally {
      setAutoAssigning(false);
    }
  }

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

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-50">{eventTitle || 'Mesas'}</h1>
          <p className="text-zinc-500 text-sm">
            Arrastra un grupo completo a una mesa, usa el selector, o asigna todo de un jalón
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleAutoAssign}
            disabled={autoAssigning || tables.length === 0 || unassignedGroups.length === 0}
            className="flex items-center gap-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white px-4 py-2 rounded-md transition font-semibold shadow-lg shadow-purple-950/50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {autoAssigning ? <Loader2 size={18} className="animate-spin" /> : <Shuffle size={18} />}
            Asignar automáticamente
          </button>
          <button
            onClick={() => {
              setTableError('');
              setIsTableModalOpen(true);
            }}
            className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-zinc-200 px-4 py-2 rounded-md transition-colors font-medium"
          >
            <Plus size={18} />
            Nueva mesa
          </button>
        </div>
      </div>

      {autoAssignMessage && (
        <div className="mb-4 flex items-center gap-2 p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-sm">
          <CheckCircle2 size={18} className="shrink-0" />
          {autoAssignMessage}
        </div>
      )}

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
              {unassignedGroups.length === 0 ? (
                <p className="text-xs text-zinc-500">Todos los invitados tienen mesa asignada.</p>
              ) : (
                unassignedGroups.map((group) => (
                  <GroupChip
                    key={group.groupName}
                    groupName={group.groupName}
                    guests={group.guests}
                    tables={tables}
                    onAssign={assignGuestsToTable}
                  />
                ))
              )}
            </div>
          </div>

          <div>
            {tables.length === 0 ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                  <LayoutGrid size={22} className="text-indigo-400" />
                </div>
                <p className="text-zinc-300 font-medium mb-1">Aún no tienes mesas creadas.</p>
                <p className="text-zinc-500 text-sm mb-6">Crea tus mesas para empezar a distribuir invitados.</p>
                <button
                  onClick={() => setIsTableModalOpen(true)}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md transition-colors font-medium"
                >
                  <Plus size={18} />
                  Crear mesas
                </button>
              </div>
            ) : (
              <>
                {/* La mesa principal va destacada y sola arriba, como al
                    frente de un salón real, antes de la cuadrícula del resto. */}
                {principalTable && (
                  <div className="mb-4">
                    <TableCard
                      table={principalTable}
                      guestsAtTable={guests.filter((g) => g.tableId === principalTable.id)}
                      allTables={tables}
                      isDragOver={dragOverZone === principalTable.id}
                      onDragOver={() => setDragOverZone(principalTable.id)}
                      onDragLeave={() => setDragOverZone(null)}
                      onDrop={(e) => handleDrop(e, principalTable.id)}
                      onDelete={() => handleDeleteTable(principalTable.id)}
                      onAssign={assignGuestsToTable}
                    />
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 content-start">
                  {regularTables.map((table) => (
                    <TableCard
                      key={table.id}
                      table={table}
                      guestsAtTable={guests.filter((g) => g.tableId === table.id)}
                      allTables={tables}
                      isDragOver={dragOverZone === table.id}
                      onDragOver={() => setDragOverZone(table.id)}
                      onDragLeave={() => setDragOverZone(null)}
                      onDrop={(e) => handleDrop(e, table.id)}
                      onDelete={() => handleDeleteTable(table.id)}
                      onAssign={assignGuestsToTable}
                    />
                  ))}
                </div>
              </>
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

interface TableCardProps {
  table: TableDoc;
  guestsAtTable: GuestDoc[];
  allTables: TableDoc[];
  isDragOver: boolean;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent) => void;
  onDelete: () => void;
  onAssign: (guestIds: string[], tableId: string | null) => void;
}

function TableCard({
  table,
  guestsAtTable,
  allTables,
  isDragOver,
  onDragOver,
  onDragLeave,
  onDrop,
  onDelete,
  onAssign,
}: TableCardProps) {
  const passesUsed = guestsAtTable.reduce((sum, g) => sum + (g.passesAssigned || 0), 0);
  const isOverCapacity = passesUsed > table.capacity;
  const isPrincipal = Boolean(table.isPrincipal);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`border rounded-lg p-4 flex flex-col gap-3 transition-colors ${
        isPrincipal ? 'bg-gradient-to-b from-amber-500/10 via-zinc-900 to-zinc-900' : 'bg-zinc-900'
      } ${
        isDragOver ? 'border-indigo-500' : isPrincipal ? 'border-amber-500/30' : 'border-zinc-800'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className={`font-semibold flex items-center gap-1.5 ${isPrincipal ? 'text-amber-200' : 'text-zinc-50'}`}>
          {isPrincipal && <Crown size={16} className="text-amber-400 shrink-0" />}
          {table.name}
        </h3>
        <button
          onClick={onDelete}
          aria-label={`Eliminar ${table.name}`}
          className="text-zinc-600 hover:text-red-400 transition-colors shrink-0"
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

      <div className={isPrincipal ? 'grid grid-cols-1 sm:grid-cols-2 gap-2 min-h-[2rem]' : 'space-y-2 min-h-[2rem]'}>
        {guestsAtTable.length === 0 ? (
          <p className="text-xs text-zinc-600 italic">Arrastra invitados aquí</p>
        ) : (
          guestsAtTable.map((guest) => (
            <GuestChip key={guest.id} guest={guest} tables={allTables} onAssign={onAssign} />
          ))
        )}
      </div>
    </div>
  );
}

interface GuestChipProps {
  guest: GuestDoc;
  tables: TableDoc[];
  onAssign: (guestIds: string[], tableId: string | null) => void;
}

function GuestChip({ guest, tables, onAssign }: GuestChipProps) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify([guest.id]));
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
        onChange={(e) => onAssign([guest.id], e.target.value || null)}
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

interface GroupChipProps {
  groupName: string;
  guests: GuestDoc[];
  tables: TableDoc[];
  onAssign: (guestIds: string[], tableId: string | null) => void;
}

function GroupChip({ groupName, guests, tables, onAssign }: GroupChipProps) {
  const guestIds = guests.map((g) => g.id);
  const totalPasses = guests.reduce((sum, g) => sum + (g.passesAssigned || 0), 0);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify(guestIds));
        e.dataTransfer.effectAllowed = 'move';
      }}
      className="bg-zinc-800/60 border border-zinc-700 rounded-lg px-2.5 py-2 cursor-grab active:cursor-grabbing"
    >
      <div className="flex items-center gap-2">
        <GripVertical size={14} className="text-zinc-600 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-zinc-100 truncate">{groupName}</p>
          <p className="text-xs text-zinc-500 truncate">
            {guests.length} {guests.length === 1 ? 'invitado' : 'invitados'} · {totalPasses}{' '}
            {totalPasses === 1 ? 'pase' : 'pases'}
          </p>
        </div>
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) onAssign(guestIds, e.target.value);
          }}
          aria-label={`Asignar mesa al grupo ${groupName}`}
          className="shrink-0 bg-zinc-900 border border-zinc-700 rounded-md text-xs text-zinc-300 px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-500/50"
        >
          <option value="">Asignar mesa...</option>
          {tables.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
