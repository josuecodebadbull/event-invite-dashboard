import { useEffect, useState, type FormEvent } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { X, UserPlus, Trash2, Link2, Check, Loader2, Info } from 'lucide-react';
import { db, functions } from '../firebase';
import { useAuth } from '../context/AuthContext';
import type { StaffDoc } from '../types/staff';

interface StaffModalProps {
  open: boolean;
  onClose: () => void;
  eventId: string;
}

interface InviteResponse {
  success: boolean;
  pending: boolean;
  email: string;
}

const inviteEventStaff = httpsCallable<{ eventId: string; email: string }, InviteResponse>(
  functions,
  'inviteEventStaff'
);
const removeEventStaff = httpsCallable<{ eventId: string; uid: string }, { success: boolean }>(
  functions,
  'removeEventStaff'
);

export default function StaffModal({ open, onClose, eventId }: StaffModalProps) {
  const { user } = useAuth();

  const [staff, setStaff] = useState<StaffDoc[]>([]);
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [pendingNotice, setPendingNotice] = useState('');
  const [removingUid, setRemovingUid] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    const staffQuery = query(collection(db, 'events', eventId, 'staff'), where('ownerId', '==', user.uid));
    const unsubscribe = onSnapshot(staffQuery, (snap) => {
      setStaff(snap.docs.map((d) => d.data() as StaffDoc));
    });
    return () => unsubscribe();
  }, [open, user, eventId]);

  useEffect(() => {
    if (open) {
      setEmail('');
      setInviteError('');
      setPendingNotice('');
      setLinkCopied(false);
    }
  }, [open]);

  if (!open) return null;

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;

    setInviting(true);
    setInviteError('');
    setPendingNotice('');
    try {
      const result = await inviteEventStaff({ eventId, email: trimmed });
      setEmail('');
      if (result.data.pending) {
        setPendingNotice(
          `${result.data.email} todavía no tiene cuenta. En cuanto inicie sesión por primera vez con este correo (con Google o cualquier método), quedará con acceso automático a este evento. Comparte el enlace del escáner con ella/él para que sepa a dónde entrar.`
        );
      }
    } catch (err) {
      console.error('Error al invitar personal:', err);
      const message = err instanceof Error ? err.message : 'No se pudo invitar a esta persona. Intenta de nuevo.';
      setInviteError(message);
    } finally {
      setInviting(false);
    }
  }

  async function handleRemove(staffUid: string) {
    setRemovingUid(staffUid);
    try {
      await removeEventStaff({ eventId, uid: staffUid });
    } catch (err) {
      console.error('Error al quitar acceso:', err);
    } finally {
      setRemovingUid('');
    }
  }

  async function handleCopyScanLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/events/${eventId}/scan`);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (err) {
      console.error('Error al copiar el enlace:', err);
    }
  }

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

        <h2 className="text-lg font-semibold text-zinc-50 mb-1">Personal de escaneo</h2>
        <p className="text-sm text-zinc-500 mb-6">
          Invita a quien va a validar entradas en la puerta. Solo tiene acceso al escáner de este evento, nunca
          puede crear eventos propios.
        </p>

        <form onSubmit={handleInvite} className="flex gap-2 mb-4">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@ejemplo.com"
            className="flex-1 bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
          />
          <button
            type="submit"
            disabled={inviting || !email.trim()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors font-medium disabled:opacity-60 shrink-0"
          >
            {inviting ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
            Invitar
          </button>
        </form>

        {inviteError && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
            {inviteError}
          </div>
        )}

        {pendingNotice && (
          <div className="mb-4 flex items-start gap-2 p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-sm text-indigo-300">
            <Info size={16} className="shrink-0 mt-0.5" />
            <p>{pendingNotice}</p>
          </div>
        )}

        <div className="space-y-2 mb-6">
          {staff.length === 0 ? (
            <p className="text-sm text-zinc-600 italic">Todavía no has invitado a nadie.</p>
          ) : (
            staff.map((s) => (
              <div
                key={s.uid}
                className="flex items-center justify-between bg-zinc-800/40 border border-zinc-800 rounded-lg px-3 py-2.5"
              >
                <span className="text-sm text-zinc-200 truncate">{s.email}</span>
                <button
                  onClick={() => handleRemove(s.uid)}
                  disabled={removingUid === s.uid}
                  aria-label={`Quitar a ${s.email}`}
                  className="text-zinc-500 hover:text-red-400 transition-colors shrink-0 disabled:opacity-50"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          )}
        </div>

        <button
          onClick={handleCopyScanLink}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors font-medium"
        >
          {linkCopied ? <Check size={16} /> : <Link2 size={16} />}
          {linkCopied ? 'Enlace copiado' : 'Copiar enlace del escáner'}
        </button>
      </div>
    </div>
  );
}
