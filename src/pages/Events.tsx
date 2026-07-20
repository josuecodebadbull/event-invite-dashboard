import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, addDoc, query, where, getDocs, serverTimestamp } from 'firebase/firestore';
import { Plus, CalendarDays, Pencil, PartyPopper, Loader2, AlertCircle, Sparkles } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import EventFormModal from '../components/EventFormModal';
import EventChatAssistant from '../components/EventChatAssistant';
import type { EventDoc, EventType } from '../types/event';

export default function Events() {
  // El uid del usuario autenticado lo obtenemos del AuthContext, que ya
  // se suscribe a onAuthStateChanged una sola vez para toda la app.
  const { user } = useAuth();

  const [events, setEvents] = useState<EventDoc[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [chatCreationError, setChatCreationError] = useState('');

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    async function fetchEvents(uid: string) {
      setLoadingEvents(true);
      setLoadError('');
      try {
        // Query estricta: solo los eventos cuyo ownerId sea el del usuario logueado.
        const eventsQuery = query(collection(db, 'events'), where('ownerId', '==', uid));
        const snapshot = await getDocs(eventsQuery);
        const data = snapshot.docs.map(
          (docSnap) => ({ id: docSnap.id, ...docSnap.data() } as EventDoc)
        );
        data.sort((a, b) => (a.date < b.date ? 1 : -1));
        if (!cancelled) setEvents(data);
      } catch (err) {
        console.error('Error al cargar eventos:', err);
        if (!cancelled) setLoadError('No se pudieron cargar tus eventos. Intenta de nuevo.');
      } finally {
        if (!cancelled) setLoadingEvents(false);
      }
    }

    fetchEvents(user.uid);
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function createEvent(formData: { title: string; date: string; type: EventType }) {
    if (!user) return;
    const docRef = await addDoc(collection(db, 'events'), {
      title: formData.title,
      date: formData.date,
      type: formData.type,
      ownerId: user.uid,
      status: 'draft',
      createdAt: serverTimestamp(),
    });

    const newEvent: EventDoc = {
      id: docRef.id,
      title: formData.title,
      date: formData.date,
      type: formData.type,
      ownerId: user.uid,
      status: 'draft',
    };

    setEvents((prev) => [newEvent, ...prev].sort((a, b) => (a.date < b.date ? 1 : -1)));
  }

  async function handleCreateEvent(formData: { title: string; date: string; type: EventType }) {
    setSubmitting(true);
    setFormError('');
    try {
      await createEvent(formData);
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error al crear evento:', err);
      setFormError('No se pudo crear el evento. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChatConfirm(formData: { title: string; date: string; type: EventType }) {
    setSubmitting(true);
    setChatCreationError('');
    try {
      await createEvent(formData);
      setIsChatOpen(false);
    } catch (err) {
      console.error('Error al crear evento desde el chat:', err);
      setChatCreationError('No se pudo crear el evento. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-zinc-50">Mis Eventos</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setChatCreationError('');
              setIsChatOpen(true);
            }}
            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-indigo-500/30 text-indigo-300 px-4 py-2 rounded-md transition-colors font-medium"
          >
            <Sparkles size={18} />
            Crear con IA
          </button>
          <button
            onClick={() => {
              setFormError('');
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md transition-colors font-medium shadow-sm shadow-indigo-950/50"
          >
            <Plus size={18} />
            Nuevo Evento
          </button>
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
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md transition-colors font-medium"
          >
            <Plus size={18} />
            Crear mi primer evento
          </button>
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
                to={`/events/${event.id}/guests`}
                className="mt-2 flex items-center justify-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 border border-zinc-800 hover:border-indigo-500/30 rounded-md py-2 transition-colors"
              >
                <Pencil size={16} />
                Gestionar
              </Link>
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

      <EventChatAssistant
        open={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        onConfirm={handleChatConfirm}
        creating={submitting}
        creationError={chatCreationError}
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
