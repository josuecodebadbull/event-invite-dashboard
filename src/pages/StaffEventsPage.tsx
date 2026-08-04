import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { CalendarDays, Loader2, ScanLine, AlertCircle, ScanEye } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import type { EventDoc } from '../types/event';

export default function StaffEventsPage() {
  const { user } = useAuth();

  const [events, setEvents] = useState<EventDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchStaffEvents(uid: string) {
      setLoading(true);
      setLoadError('');
      try {
        const userSnap = await getDoc(doc(db, 'users', uid));
        const eventIds = (userSnap.data()?.staffEventIds as string[] | undefined) ?? [];

        const results = await Promise.all(
          eventIds.map(async (id) => {
            const eventSnap = await getDoc(doc(db, 'events', id));
            if (!eventSnap.exists()) return null;
            return { id: eventSnap.id, ...eventSnap.data() } as EventDoc;
          })
        );

        if (!cancelled) setEvents(results.filter((e): e is EventDoc => e !== null));
      } catch (err) {
        console.error('Error al cargar tus eventos asignados:', err);
        if (!cancelled) setLoadError('No se pudieron cargar tus eventos. Intenta de nuevo.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchStaffEvents(user.uid);
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-zinc-50">Eventos asignados</h1>
        <p className="text-zinc-500 text-sm">Escanea entradas en los eventos donde te invitaron como personal.</p>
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
          Cargando...
        </div>
      ) : events.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
            <ScanEye size={22} className="text-indigo-400" />
          </div>
          <p className="text-zinc-300 font-medium mb-1">Todavía no tienes eventos asignados.</p>
          <p className="text-zinc-500 text-sm">
            Cuando un organizador te invite a escanear en su evento, aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((event) => (
            <div
              key={event.id}
              className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 flex flex-col gap-3 hover:border-zinc-700 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-zinc-50 font-semibold leading-snug">{event.title}</h3>
                <span className="shrink-0 text-xs font-medium px-2 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                  {event.type}
                </span>
              </div>

              <div className="flex items-center gap-2 text-sm text-zinc-500">
                <CalendarDays size={16} />
                {formatDate(event.date)}
              </div>

              <Link
                to={`/events/${event.id}/scan`}
                className="mt-2 flex items-center justify-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 border border-zinc-800 hover:border-indigo-500/30 rounded-md py-2 transition-colors"
              >
                <ScanLine size={16} />
                Escanear
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatDate(isoDate: string): string {
  if (!isoDate) return 'Sin fecha';
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
}
