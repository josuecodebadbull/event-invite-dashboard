import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { EventType } from '../types/event';

const EVENT_TYPES: EventType[] = ['Boda', 'XV Años', 'Graduación', 'Otro'];

interface EventFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { title: string; date: string; type: EventType }) => Promise<void> | void;
  submitting: boolean;
  error: string;
}

export default function EventFormModal({
  open,
  onClose,
  onSubmit,
  submitting,
  error,
}: EventFormModalProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [type, setType] = useState<EventType>('Boda');

  // Reinicia el formulario cada vez que el modal se abre.
  useEffect(() => {
    if (open) {
      setTitle('');
      setDate('');
      setType('Boda');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onSubmit({ title: title.trim(), date, type });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl shadow-black/40 p-6 relative">
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-4 top-4 text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <X size={20} />
        </button>

        <h2 className="text-lg font-semibold text-zinc-50 mb-1">Nuevo evento</h2>
        <p className="text-sm text-zinc-500 mb-6">Completa los datos básicos, podrás editarlo después.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="event-title" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Título del evento
            </label>
            <input
              id="event-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Boda de Ana y Luis"
              required
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="event-date" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Fecha del evento
            </label>
            <input
              id="event-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors [color-scheme:dark]"
            />
          </div>

          <div>
            <label htmlFor="event-type" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Tipo de evento
            </label>
            <select
              id="event-type"
              value={type}
              onChange={(e) => setType(e.target.value as EventType)}
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            >
              {EVENT_TYPES.map((option) => (
                <option key={option} value={option} className="bg-zinc-900">
                  {option}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors font-medium shadow-sm shadow-indigo-950/50 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? 'Guardando...' : 'Crear evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
