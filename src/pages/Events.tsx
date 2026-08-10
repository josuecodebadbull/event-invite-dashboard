import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { Plus, CalendarDays, Pencil, PartyPopper, Loader2, AlertCircle, Trash2 } from 'lucide-react';
import { db, functions } from '../firebase';
import { useAuth } from '../context/AuthContext';
import EventFormModal from '../components/EventFormModal';
import { TIER_BADGE_CLASS, TIER_LABELS } from '../types/tier';
import type { EventDoc, EventType } from '../types/event';

const callCreatePaidEvent = httpsCallable<
  { orderId: string; title: string; date: string; type: EventType },
  { eventId: string; tier: EventDoc['tier'] }
>(functions, 'createPaidEvent');

const callDeleteEvent = httpsCallable<{ eventId: string }, { success: boolean }>(functions, 'deleteEvent');

async function fetchOwnedEvents(uid: string): Promise<EventDoc[]> {
  // Query estricta: solo los eventos cuyo ownerId sea el del usuario logueado.
  const eventsQuery = query(collection(db, 'events'), where('ownerId', '==', uid));
  const snapshot = await getDocs(eventsQuery);
  const data = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as EventDoc));
  data.sort((a, b) => (a.date < b.date ? 1 : -1));
  return data;
}

export default function Events() {
  // El uid del usuario autenticado lo obtenemos del AuthContext, que ya
  // se suscribe a onAuthStateChanged una sola vez para toda la app.
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const orderId = searchParams.get('orderId') || '';

  const [events, setEvents] = useState<EventDoc[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [deletingId, setDeletingId] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    setLoadingEvents(true);
    setLoadError('');
    fetchOwnedEvents(user.uid)
      .then((data) => {
        if (!cancelled) setEvents(data);
      })
      .catch((err) => {
        console.error('Error al cargar eventos:', err);
        if (!cancelled) setLoadError('No se pudieron cargar tus eventos. Intenta de nuevo.');
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Si llegamos aquí desde el checkout con una orden ya pagada, abrimos el
  // formulario rápido directamente en vez de mandar al organizador a buscar
  // el botón "Nuevo Evento".
  useEffect(() => {
    if (orderId) setIsModalOpen(true);
  }, [orderId]);

  async function handleCreateEvent(formData: { title: string; date: string; type: EventType }) {
    if (!user || !orderId) return;
    setSubmitting(true);
    setFormError('');
    try {
      const result = await callCreatePaidEvent({ orderId, ...formData });
      setIsModalOpen(false);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('orderId');
        return next;
      });
      // El plan Premium incluye el Diseñador con IA: llevamos ahí directo en
      // vez de dejar al organizador en la lista de eventos.
      if (result.data.tier === 'premium') {
        navigate(`/events/${result.data.eventId}/design`);
        return;
      }
      const data = await fetchOwnedEvents(user.uid);
      setEvents(data);
    } catch (err) {
      console.error('Error al crear evento:', err);
      setFormError('No se pudo crear el evento. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteEvent(event: EventDoc) {
    if (!user) return;
    const confirmed = window.confirm(
      `¿Eliminar "${event.title}"? Esto borra el evento, sus invitados, mesas, personal y galería de forma permanente. No se puede deshacer.`
    );
    if (!confirmed) return;

    setDeletingId(event.id);
    setLoadError('');
    try {
      await callDeleteEvent({ eventId: event.id });
      setEvents((prev) => prev.filter((e) => e.id !== event.id));
    } catch (err) {
      console.error('Error al borrar evento:', err);
      setLoadError('No se pudo borrar el evento. Intenta de nuevo.');
    } finally {
      setDeletingId('');
    }
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold text-zinc-50">Mis Eventos</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/events/new"
            className="flex items-center gap-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white px-4 py-2 rounded-md transition font-semibold shadow-lg shadow-purple-950/50"
          >
            <Plus size={18} />
            Nuevo Evento
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
          <AlertCircle size={18} />
          {loadError}
        </div>
      )}

      {loadingEvents ? (
        <div className="flex items-center justify-center py-24 text-zinc-500">
          <Loader2 className="animate-spin mr-2" size={20} />
          Cargando eventos...
        </div>
      ) : events.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
            <PartyPopper size={22} className="text-indigo-400" />
          </div>
          <p className="text-zinc-300 font-medium mb-1">Aún no tienes eventos creados.</p>
          <p className="text-zinc-500 text-sm mb-6">Crea tu primer evento para empezar a organizarlo.</p>
          <Link
            to="/events/new"
            className="inline-flex items-center gap-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white px-4 py-2 rounded-md transition font-semibold shadow-lg shadow-purple-950/50"
          >
            <Plus size={18} />
            Crear mi primer evento
          </Link>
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

              <span
                className={`self-start text-xs font-medium px-2 py-1 rounded-full border ${TIER_BADGE_CLASS[event.tier ?? 'basico']}`}
              >
                Plan {TIER_LABELS[event.tier ?? 'basico']}
              </span>

              <div className="mt-2 flex items-center gap-2">
                <Link
                  to={`/events/${event.id}/guests`}
                  className="flex-1 flex items-center justify-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 border border-zinc-800 hover:border-indigo-500/30 rounded-md py-2 transition-colors"
                >
                  <Pencil size={16} />
                  Gestionar
                </Link>
                <button
                  onClick={() => handleDeleteEvent(event)}
                  disabled={deletingId === event.id}
                  aria-label={`Eliminar ${event.title}`}
                  className="flex items-center justify-center h-9 w-9 shrink-0 text-zinc-500 hover:text-red-400 border border-zinc-800 hover:border-red-500/30 rounded-md transition-colors disabled:opacity-60"
                >
                  {deletingId === event.id ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Trash2 size={16} />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <EventFormModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateEvent}
        submitting={submitting}
        error={formError}
      />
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
