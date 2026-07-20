import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import QRCode from 'qrcode';
import { CalendarDays, CheckCircle2, XCircle, Loader2, AlertCircle, PartyPopper } from 'lucide-react';
import { functions } from '../firebase';
import { inviteUrl } from '../utils/inviteCode';
import type { EventType } from '../types/event';
import type { RsvpStatus } from '../types/guest';

interface InviteData {
  event: { title: string; date: string; type: EventType };
  guest: {
    fullName: string;
    groupName: string;
    passesAssigned: number;
    rsvpStatus: RsvpStatus;
    dietaryNotes: string;
  };
}

const getInvite = httpsCallable<{ eventId: string; code: string }, InviteData>(functions, 'getInvite');
const submitRsvp = httpsCallable<
  { eventId: string; code: string; rsvpStatus: 'confirmed' | 'declined'; dietaryNotes?: string },
  { success: boolean }
>(functions, 'submitRsvp');

export default function InvitePage() {
  const { eventId, code } = useParams<{ eventId: string; code: string }>();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<InviteData | null>(null);

  const [dietaryNotes, setDietaryNotes] = useState('');
  const [submitting, setSubmitting] = useState<'confirmed' | 'declined' | null>(null);
  const [submitError, setSubmitError] = useState('');
  const [editing, setEditing] = useState(false);

  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!eventId || !code) return;
    let cancelled = false;

    getInvite({ eventId, code })
      .then((result) => {
        if (cancelled) return;
        setData(result.data);
        setDietaryNotes(result.data.guest.dietaryNotes);
      })
      .catch((err) => {
        console.error('Error al cargar la invitación:', err);
        if (!cancelled) setLoadError('No encontramos esta invitación. Verifica el enlace.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [eventId, code]);

  useEffect(() => {
    if (!eventId || !code || data?.guest.rsvpStatus !== 'confirmed') {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(inviteUrl(eventId, code), { width: 220, margin: 1 })
      .then(setQrDataUrl)
      .catch((err) => console.error('Error al generar el QR:', err));
  }, [eventId, code, data?.guest.rsvpStatus]);

  async function handleRespond(rsvpStatus: 'confirmed' | 'declined') {
    if (!eventId || !code) return;
    setSubmitting(rsvpStatus);
    setSubmitError('');
    try {
      await submitRsvp({ eventId, code, rsvpStatus, dietaryNotes });
      setData((prev) => (prev ? { ...prev, guest: { ...prev.guest, rsvpStatus, dietaryNotes } } : prev));
      setEditing(false);
    } catch (err) {
      console.error('Error al enviar la confirmación:', err);
      setSubmitError('No se pudo enviar tu respuesta. Intenta de nuevo.');
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-indigo-500/10 blur-3xl" />

      <div className="relative w-full max-w-md bg-zinc-900/80 backdrop-blur-xl p-8 rounded-2xl shadow-2xl shadow-black/40 border border-zinc-800">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-zinc-500">
            <Loader2 className="animate-spin mr-2" size={20} />
            Cargando invitación...
          </div>
        ) : loadError || !data ? (
          <div className="text-center py-6">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 border border-red-500/20">
              <AlertCircle size={22} className="text-red-400" />
            </div>
            <p className="text-zinc-200 font-medium mb-1">Invitación no encontrada</p>
            <p className="text-zinc-500 text-sm">{loadError || 'Verifica que el enlace esté completo.'}</p>
          </div>
        ) : (
          <>
            <div className="text-center mb-6">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                <PartyPopper size={22} className="text-indigo-400" />
              </div>
              <h1 className="text-2xl font-semibold text-zinc-50 mb-1">{data.event.title}</h1>
              <div className="flex items-center justify-center gap-2 text-sm text-zinc-400">
                <CalendarDays size={16} />
                {formatDate(data.event.date)}
                <span className="text-zinc-700">·</span>
                {data.event.type}
              </div>
            </div>

            <p className="text-center text-zinc-300 mb-6">
              Hola, <span className="font-medium text-zinc-100">{data.guest.fullName}</span>. Tienes{' '}
              {data.guest.passesAssigned} {data.guest.passesAssigned === 1 ? 'pase' : 'pases'} asignados.
            </p>

            {data.guest.rsvpStatus !== 'pending' && !editing ? (
              <ConfirmationSummary
                status={data.guest.rsvpStatus}
                dietaryNotes={data.guest.dietaryNotes}
                qrDataUrl={qrDataUrl}
                onEdit={() => setEditing(true)}
              />
            ) : (
              <div className="space-y-4">
                <div>
                  <label htmlFor="dietary-notes" className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Notas / dieta especial (opcional)
                  </label>
                  <textarea
                    id="dietary-notes"
                    value={dietaryNotes}
                    onChange={(e) => setDietaryNotes(e.target.value)}
                    rows={2}
                    maxLength={300}
                    placeholder="Ej. Vegetariano, alergia a nueces"
                    className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors resize-none"
                  />
                </div>

                {submitError && (
                  <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
                    {submitError}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    onClick={() => handleRespond('declined')}
                    disabled={submitting !== null}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors font-medium disabled:opacity-60"
                  >
                    <XCircle size={18} />
                    {submitting === 'declined' ? 'Enviando...' : 'No podré asistir'}
                  </button>
                  <button
                    onClick={() => handleRespond('confirmed')}
                    disabled={submitting !== null}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors font-medium shadow-sm shadow-indigo-950/50 disabled:opacity-60"
                  >
                    <CheckCircle2 size={18} />
                    {submitting === 'confirmed' ? 'Enviando...' : 'Sí, asistiré'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface ConfirmationSummaryProps {
  status: RsvpStatus;
  dietaryNotes: string;
  qrDataUrl: string;
  onEdit: () => void;
}

function ConfirmationSummary({ status, dietaryNotes, qrDataUrl, onEdit }: ConfirmationSummaryProps) {
  if (status === 'confirmed') {
    return (
      <div className="text-center space-y-4">
        <div className="flex items-center justify-center gap-2 text-emerald-400 text-sm font-medium">
          <CheckCircle2 size={18} />
          Tu asistencia está confirmada
        </div>
        {dietaryNotes && <p className="text-sm text-zinc-400">Notas: {dietaryNotes}</p>}
        {qrDataUrl && (
          <div className="bg-white rounded-xl p-4 inline-block">
            <img src={qrDataUrl} alt="Código QR de acceso" width={220} height={220} />
          </div>
        )}
        <p className="text-xs text-zinc-500">Muestra este código QR el día del evento para tu acceso.</p>
        <button onClick={onEdit} className="text-sm text-indigo-400 hover:text-indigo-300">
          Actualizar mi respuesta
        </button>
      </div>
    );
  }

  return (
    <div className="text-center space-y-3">
      <div className="flex items-center justify-center gap-2 text-zinc-400 text-sm font-medium">
        <XCircle size={18} />
        Registramos que no podrás asistir
      </div>
      <p className="text-sm text-zinc-500">Lamentamos que no puedas acompañarnos.</p>
      <button onClick={onEdit} className="text-sm text-indigo-400 hover:text-indigo-300">
        Cambiar mi respuesta
      </button>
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
