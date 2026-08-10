import { CalendarDays, Clock, MapPin, Shirt, Gift, ExternalLink } from 'lucide-react';
import { mapsEmbedUrl, mapsSearchUrl } from '../utils/maps';

interface BasicInviteCardProps {
  title: string;
  date: string;
  type: string;
  time?: string;
  venueName?: string;
  address?: string;
  dressCode?: string;
  giftRegistry?: string;
  welcomeMessage?: string;
  coverImageUrl?: string;
  guestName?: string;
  children?: React.ReactNode;
}

export default function BasicInviteCard({
  title,
  date,
  type,
  time,
  venueName,
  address,
  dressCode,
  giftRegistry,
  welcomeMessage,
  coverImageUrl,
  guestName,
  children,
}: BasicInviteCardProps) {
  return (
    <div className="relative w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl shadow-black/40 bg-white border border-zinc-100">
      {/* Cover Image */}
      {coverImageUrl && (
        <div className="relative h-64 sm:h-80 overflow-hidden bg-gradient-to-b from-zinc-200 to-zinc-100">
          <img src={coverImageUrl} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent" />
        </div>
      )}

      {/* Content */}
      <div className="relative px-6 sm:px-10 py-8 sm:py-12">
        {/* Header */}
        <div className="mb-8">
          <div className="mb-4">
            <h1 className="text-4xl sm:text-5xl font-light tracking-tight text-zinc-950 mb-3">{title}</h1>
            <div className="w-12 h-1 bg-gradient-to-r from-zinc-900 to-zinc-400 rounded-full" />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-zinc-600 mt-4">
            <div className="flex items-center gap-2">
              <CalendarDays size={18} className="text-zinc-400" />
              <span>{formatDate(date)}</span>
            </div>
            <span className="w-1 h-1 bg-zinc-300 rounded-full" />
            <span className="font-medium text-zinc-800">{type}</span>
          </div>

          {welcomeMessage && <p className="mt-4 text-sm sm:text-base text-zinc-700 italic font-light">{welcomeMessage}</p>}
        </div>

        {/* Details Section */}
        {(time || venueName || address || dressCode || giftRegistry) && (
          <div className="mb-8 space-y-6">
            {time && (
              <div className="flex items-start gap-4">
                <div className="pt-1">
                  <Clock size={20} className="text-zinc-400" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-1">Hora</p>
                  <p className="text-lg text-zinc-900">{time}</p>
                </div>
              </div>
            )}

            {(venueName || address) && (
              <div>
                <div className="flex items-start gap-4 mb-4">
                  <div className="pt-1">
                    <MapPin size={20} className="text-zinc-400" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-1">Ubicación</p>
                    {venueName && <p className="text-lg font-medium text-zinc-900 mb-1">{venueName}</p>}
                    {address && <p className="text-sm text-zinc-600">{address}</p>}
                  </div>
                </div>
                {address && (
                  <div className="ml-10 space-y-3">
                    <iframe
                      title="Ubicación del evento"
                      src={mapsEmbedUrl(address)}
                      className="w-full h-48 rounded-lg border border-zinc-200"
                      loading="lazy"
                    />
                    <a
                      href={mapsSearchUrl(address)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 transition-colors"
                    >
                      <ExternalLink size={14} />
                      Abrir en Google Maps
                    </a>
                  </div>
                )}
              </div>
            )}

            {dressCode && (
              <div className="flex items-start gap-4">
                <div className="pt-1">
                  <Shirt size={20} className="text-zinc-400" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-1">Código de vestimenta</p>
                  <p className="text-base text-zinc-900">{dressCode}</p>
                </div>
              </div>
            )}

            {giftRegistry && (
              <div className="flex items-start gap-4">
                <div className="pt-1">
                  <Gift size={20} className="text-zinc-400" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-1">Mesa de regalos</p>
                  <p className="text-base text-zinc-900">{giftRegistry}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Guest Name */}
        {guestName && (
          <div className="mb-8 pt-6 border-t border-zinc-200">
            <p className="text-sm text-zinc-700">
              Hola, <span className="font-semibold text-zinc-900">{guestName}</span>
            </p>
          </div>
        )}

        {/* Children (RSVP Section) */}
        {children && <div className="border-t border-zinc-200 pt-6">{children}</div>}
      </div>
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
