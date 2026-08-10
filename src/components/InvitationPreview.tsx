import type { ChangeEvent } from 'react';
import {
  CalendarDays,
  Clock,
  MapPin,
  Shirt,
  Gift,
  ImagePlus,
  PartyPopper,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { mapsEmbedUrl } from '../utils/maps';
import type { EventType } from '../types/event';

export interface InvitationDraft {
  title: string;
  date: string;
  type: EventType | '';
  time: string;
  venueName: string;
  address: string;
  dressCode: string;
  giftRegistry: string;
}

interface InvitationPreviewProps {
  invitation: InvitationDraft;
  ready: boolean;
  welcomeMessage: string;
  onWelcomeMessageChange: (value: string) => void;
  coverPreviewUrl: string;
  onCoverChange: (e: ChangeEvent<HTMLInputElement>) => void;
  coverError: string;
  onConfirm: () => void;
  creating: boolean;
  uploadingPhoto: boolean;
  creationError: string;
  confirmLabel?: string;
  incompleteLabel?: string;
  busyLabel?: string;
}

const FIELD_COUNT = 6;

export default function InvitationPreview({
  invitation,
  ready,
  welcomeMessage,
  onWelcomeMessageChange,
  coverPreviewUrl,
  onCoverChange,
  coverError,
  onConfirm,
  creating,
  uploadingPhoto,
  creationError,
  confirmLabel = 'Confirmar y crear evento',
  incompleteLabel = 'Completa la conversación para continuar',
  busyLabel = 'Creando...',
}: InvitationPreviewProps) {
  const filledCount = [
    invitation.title,
    invitation.date,
    invitation.type,
    invitation.time,
    invitation.venueName,
    invitation.address,
  ].filter(Boolean).length;

  const busy = creating || uploadingPhoto;

  return (
    <div className="lg:h-full lg:overflow-y-auto">
      <div className="px-4 sm:px-6 py-4 border-b border-zinc-800 lg:sticky lg:top-0 bg-zinc-950/80 backdrop-blur-sm z-10">
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-medium text-zinc-400 uppercase tracking-wide">Vista previa en vivo</p>
          <p className="text-xs text-zinc-500">{filledCount}/{FIELD_COUNT} datos</p>
        </div>
        <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 transition-all duration-500 ease-out"
            style={{ width: `${(filledCount / FIELD_COUNT) * 100}%` }}
          />
        </div>
      </div>

      <div className="p-4 sm:p-6">
        <div className="max-w-md mx-auto bg-zinc-900 border border-zinc-800 rounded-2xl shadow-xl shadow-black/30 overflow-hidden">
          {coverPreviewUrl ? (
            <img src={coverPreviewUrl} alt="Portada" className="w-full h-36 object-cover" />
          ) : (
            <label
              htmlFor="cover-photo-input"
              className="flex items-center justify-center gap-2 h-24 border-b border-zinc-800 bg-zinc-800/30 hover:bg-zinc-800/50 cursor-pointer transition-colors text-xs text-zinc-500"
            >
              <ImagePlus size={16} />
              Agregar foto de portada (opcional)
            </label>
          )}
          <input
            id="cover-photo-input"
            type="file"
            accept="image/*"
            onChange={onCoverChange}
            className="hidden"
          />

          <div className="p-6 text-center">
            {!coverPreviewUrl && (
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                <PartyPopper size={18} className="text-indigo-400" />
              </div>
            )}
            <h2 className={fieldClass(invitation.title, 'text-xl font-semibold')}>
              {invitation.title || 'Título de tu evento'}
            </h2>
            <div className="mt-1.5 flex items-center justify-center flex-wrap gap-x-2 gap-y-1 text-sm">
              <span className={fieldClass(invitation.date, 'flex items-center gap-1')}>
                <CalendarDays size={14} />
                {invitation.date ? formatDate(invitation.date) : 'Fecha'}
              </span>
              <span className="text-zinc-700">·</span>
              <span className={fieldClass(invitation.time, 'flex items-center gap-1')}>
                <Clock size={14} />
                {invitation.time || 'Hora'}
              </span>
              <span className="text-zinc-700">·</span>
              <span className={fieldClass(invitation.type)}>{invitation.type || 'Tipo'}</span>
            </div>

            {coverPreviewUrl && (
              <label
                htmlFor="cover-photo-input"
                className="mt-2 inline-block text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer"
              >
                Cambiar foto
              </label>
            )}
          </div>

          <div className="px-6 pb-6 space-y-4">
            <div>
              <label htmlFor="welcome-preview" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Mensaje de bienvenida
              </label>
              <textarea
                id="welcome-preview"
                value={welcomeMessage}
                onChange={(e) => onWelcomeMessageChange(e.target.value)}
                placeholder="Se redactará automáticamente cuando tengamos los datos principales..."
                rows={2}
                maxLength={400}
                className="w-full bg-zinc-800/40 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 italic placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors resize-none"
              />
            </div>

            <div className="space-y-2 bg-zinc-800/20 border border-zinc-800 rounded-lg p-3">
              <div className={fieldClass(invitation.venueName || invitation.address, 'flex items-start gap-2 text-sm')}>
                <MapPin size={15} className="shrink-0 mt-0.5" />
                <span>
                  {invitation.venueName || 'Lugar por definir'}
                  {invitation.address ? ` — ${invitation.address}` : ''}
                </span>
              </div>
              {invitation.address && (
                <iframe
                  title="Ubicación del evento"
                  src={mapsEmbedUrl(invitation.address)}
                  className="w-full h-28 rounded-lg border-0"
                  loading="lazy"
                />
              )}
              <div className={fieldClass(invitation.dressCode, 'flex items-center gap-2 text-sm')}>
                <Shirt size={15} className="shrink-0" />
                {invitation.dressCode || 'Código de vestimenta por definir'}
              </div>
              <div className={fieldClass(invitation.giftRegistry, 'flex items-center gap-2 text-sm')}>
                <Gift size={15} className="shrink-0" />
                {invitation.giftRegistry || 'Mesa de regalos por definir'}
              </div>
            </div>

            {coverError && <p className="text-xs text-red-400">{coverError}</p>}
            {creationError && (
              <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-md p-2">
                {creationError}
              </div>
            )}

            <button
              type="button"
              onClick={onConfirm}
              disabled={!ready || busy}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white transition font-semibold shadow-lg shadow-purple-950/50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {busy ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  {uploadingPhoto ? 'Subiendo foto...' : busyLabel}
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  {ready ? confirmLabel : incompleteLabel}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function fieldClass(value: string, base = ''): string {
  return `${base} ${value ? 'text-zinc-100' : 'text-zinc-600 italic'}`.trim();
}

function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}
