import { useEffect, useState, type FormEvent } from 'react';
import { X, Crown } from 'lucide-react';
import type { TableFormData } from '../types/table';

interface TableFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: TableFormData) => Promise<void> | void;
  submitting: boolean;
  error: string;
}

export default function TableFormModal({ open, onClose, onSubmit, submitting, error }: TableFormModalProps) {
  const [namePrefix, setNamePrefix] = useState('Mesa');
  const [quantity, setQuantity] = useState(1);
  const [capacity, setCapacity] = useState(8);
  const [isPrincipal, setIsPrincipal] = useState(false);

  useEffect(() => {
    if (open) {
      setNamePrefix('Mesa');
      setQuantity(1);
      setCapacity(8);
      setIsPrincipal(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!namePrefix.trim()) return;
    await onSubmit({
      namePrefix: namePrefix.trim(),
      quantity: Math.max(1, Math.min(50, quantity)),
      capacity: Math.max(1, capacity),
      isPrincipal: quantity === 1 ? isPrincipal : false,
    });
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

        <h2 className="text-lg font-semibold text-zinc-50 mb-1">Nuevas mesas</h2>
        <p className="text-sm text-zinc-500 mb-6">
          Crea varias mesas de un jalón — se numeran automáticamente.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="table-quantity" className="block text-sm font-medium text-zinc-300 mb-1.5">
                Cantidad
              </label>
              <input
                id="table-quantity"
                type="number"
                min={1}
                max={50}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                required
                className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
              />
            </div>
            <div>
              <label htmlFor="table-capacity" className="block text-sm font-medium text-zinc-300 mb-1.5">
                Capacidad c/u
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
          </div>

          <div>
            <label htmlFor="table-name" className="block text-sm font-medium text-zinc-300 mb-1.5">
              {quantity > 1 ? 'Nombre base' : 'Nombre de la mesa'}
            </label>
            <input
              id="table-name"
              type="text"
              value={namePrefix}
              onChange={(e) => setNamePrefix(e.target.value)}
              placeholder="Ej. Mesa"
              required
              autoFocus
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
            {quantity > 1 && (
              <p className="mt-1.5 text-xs text-zinc-500">
                Se crearán "{namePrefix || 'Mesa'} 1" a "{namePrefix || 'Mesa'} {quantity}".
              </p>
            )}
          </div>

          {quantity === 1 && (
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-zinc-800 bg-zinc-800/30 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrincipal}
                onChange={(e) => setIsPrincipal(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span className="text-sm text-zinc-300">
                <span className="flex items-center gap-1.5 font-medium text-amber-300">
                  <Crown size={14} />
                  Mesa principal
                </span>
                Para los novios o la festejada y su familia — se muestra destacada, al frente del salón.
              </span>
            </label>
          )}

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
              className="flex-1 px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white transition font-semibold shadow-lg shadow-purple-950/50 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? 'Creando...' : quantity > 1 ? `Crear ${quantity} mesas` : 'Crear mesa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
