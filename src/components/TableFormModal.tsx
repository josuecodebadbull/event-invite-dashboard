import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { TableFormData } from '../types/table';

interface TableFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: TableFormData) => Promise<void> | void;
  submitting: boolean;
  error: string;
}

export default function TableFormModal({ open, onClose, onSubmit, submitting, error }: TableFormModalProps) {
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(8);

  useEffect(() => {
    if (open) {
      setName('');
      setCapacity(8);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSubmit({ name: name.trim(), capacity: Math.max(1, capacity) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl shadow-black/40 p-6 relative">
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-4 top-4 text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <X size={20} />
        </button>

        <h2 className="text-lg font-semibold text-zinc-50 mb-1">Nueva mesa</h2>
        <p className="text-sm text-zinc-500 mb-6">Define el nombre y la capacidad de la mesa.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="table-name" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Nombre de la mesa
            </label>
            <input
              id="table-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Mesa 1"
              required
              autoFocus
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="table-capacity" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Capacidad (pases)
            </label>
            <input
              id="table-capacity"
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value) || 1)}
              required
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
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
              {submitting ? 'Guardando...' : 'Crear mesa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
