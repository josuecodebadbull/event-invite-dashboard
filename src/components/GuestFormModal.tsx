import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { GuestFormData } from '../types/guest';

interface GuestFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: GuestFormData) => Promise<void> | void;
  submitting: boolean;
  error: string;
}

export default function GuestFormModal({ open, onClose, onSubmit, submitting, error }: GuestFormModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [groupName, setGroupName] = useState('');
  const [passesAssigned, setPassesAssigned] = useState(1);
  const [dietaryNotes, setDietaryNotes] = useState('');

  useEffect(() => {
    if (open) {
      setFullName('');
      setPhone('');
      setEmail('');
      setGroupName('');
      setPassesAssigned(1);
      setDietaryNotes('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || !groupName.trim()) return;
    await onSubmit({
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      groupName: groupName.trim(),
      passesAssigned: Math.max(1, passesAssigned),
      dietaryNotes: dietaryNotes.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl shadow-black/40 p-6 relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-4 top-4 text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <X size={20} />
        </button>

        <h2 className="text-lg font-semibold text-zinc-50 mb-1">Agregar invitado</h2>
        <p className="text-sm text-zinc-500 mb-6">Registra manualmente a un invitado o familia.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="guest-name" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Nombre completo
            </label>
            <input
              id="guest-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. Ana Torres"
              required
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="guest-phone" className="block text-sm font-medium text-zinc-300 mb-1.5">
                Teléfono
              </label>
              <input
                id="guest-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+52 55 1234 5678"
                required
                className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
              />
            </div>
            <div>
              <label htmlFor="guest-passes" className="block text-sm font-medium text-zinc-300 mb-1.5">
                Pases
              </label>
              <input
                id="guest-passes"
                type="number"
                min={1}
                value={passesAssigned}
                onChange={(e) => setPassesAssigned(Number(e.target.value) || 1)}
                required
                className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="guest-email" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Correo (opcional)
            </label>
            <input
              id="guest-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ana@ejemplo.com"
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="guest-group" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Familia / Grupo
            </label>
            <input
              id="guest-group"
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Ej. Familia Torres"
              required
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
            />
            <p className="mt-1.5 text-xs text-zinc-500">Se usará para agrupar el código QR por familia.</p>
          </div>

          <div>
            <label htmlFor="guest-diet" className="block text-sm font-medium text-zinc-300 mb-1.5">
              Notas / dieta especial (opcional)
            </label>
            <input
              id="guest-diet"
              type="text"
              value={dietaryNotes}
              onChange={(e) => setDietaryNotes(e.target.value)}
              placeholder="Ej. Vegetariano, alergia a nueces"
              className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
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
              {submitting ? 'Guardando...' : 'Agregar invitado'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
