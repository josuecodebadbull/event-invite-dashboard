import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, Clock, MapPin, Shirt, Gift, ExternalLink } from 'lucide-react';
import { loadGoogleFont } from '../utils/googleFonts';
import { mapsEmbedUrl, mapsSearchUrl } from '../utils/maps';
import type { AnimationStyle, LayoutVariant, PremiumDesign } from '../types/design';

interface PremiumEventData {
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
}

interface PremiumInviteCardProps {
  design: PremiumDesign;
  event: PremiumEventData;
  guestName?: string;
  children?: ReactNode;
}

const ANIMATION_PARAMS: Record<AnimationStyle | '', { duration: number; y: number; type: 'tween' | 'spring'; stiffness?: number; damping?: number }> = {
  elegante: { duration: 0.9, y: 16, type: 'tween' },
  vibrante: { duration: 0.6, y: 24, type: 'spring', stiffness: 120, damping: 14 },
  dramatico: { duration: 1.3, y: 36, type: 'tween' },
  '': { duration: 0.6, y: 16, type: 'tween' },
};

function formatDate(isoDate: string): string {
  if (!isoDate) return '';
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
}

function Reveal({ children, delay = 0, animationStyle }: { children: ReactNode; delay?: number; animationStyle: AnimationStyle | '' }) {
  const params = ANIMATION_PARAMS[animationStyle];
  return (
    <motion.div
      initial={{ opacity: 0, y: params.y, scale: 0.95 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={
        params.type === 'spring'
          ? {
              type: 'spring' as const,
              stiffness: params.stiffness || 100,
              damping: params.damping || 10,
              delay,
            }
          : {
              duration: params.duration,
              ease: [0.25, 0.46, 0.45, 0.94],
              delay,
            }
      }
    >
      {children}
    </motion.div>
  );
}

const LAYOUT_ALIGN: Record<LayoutVariant | '', string> = {
  clasico: 'text-center items-center',
  editorial: 'text-left items-start',
  cinematico: 'text-center items-center',
  '': 'text-center items-center',
};

export default function PremiumInviteCard({ design, event, guestName, children }: PremiumInviteCardProps) {
  useEffect(() => {
    if (design.headingFont) loadGoogleFont(design.headingFont);
    if (design.bodyFont) loadGoogleFont(design.bodyFont);
  }, [design.headingFont, design.bodyFont]);

  const primary = design.primaryColor || '#aa3bff';
  const background = design.backgroundColor || '#16171d';
  const text = design.textColor || '#f3f4f6';
  const headingFont = design.headingFont || 'Playfair Display';
  const bodyFont = design.bodyFont || 'Inter';
  const align = LAYOUT_ALIGN[design.layoutVariant];
  const isCinematico = design.layoutVariant === 'cinematico';
  const hasCover = Boolean(event.coverImageUrl);
  const treatment = design.backgroundTreatment;

  const cardRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={cardRef}
      className="relative w-full overflow-hidden rounded-2xl border shadow-2xl shadow-black/40"
      style={{
        backgroundColor: background,
        color: text,
        borderColor: `${primary}40`,
        fontFamily: `'${bodyFont}', sans-serif`,
      }}
    >
      {/* Fondo con efectos */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        {treatment === 'gradiente-abstracto' && (
          <>
            <div
              className="absolute inset-0 animate-[premiumGradient_16s_ease_infinite]"
              style={{
                backgroundImage: `linear-gradient(120deg, ${background}, ${primary}33, ${background})`,
                backgroundSize: '200% 200%',
              }}
            />
            <motion.div
              className="absolute inset-0 pointer-events-none"
              animate={{
                background: [
                  `radial-gradient(circle at 0% 0%, ${primary}20 0%, transparent 50%)`,
                  `radial-gradient(circle at 100% 100%, ${primary}20 0%, transparent 50%)`,
                  `radial-gradient(circle at 0% 0%, ${primary}20 0%, transparent 50%)`,
                ],
              }}
              transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
            />
          </>
        )}
        {hasCover && (treatment === 'overlay-foto' || treatment === 'kenburns-foto') && (
          <>
            <img
              src={event.coverImageUrl}
              alt=""
              className={`absolute inset-0 h-full w-full object-cover ${
                treatment === 'kenburns-foto' ? 'animate-[premiumKenBurns_22s_ease-in-out_infinite_alternate]' : ''
              }`}
            />
            <div
              className="absolute inset-0"
              style={{ background: `linear-gradient(180deg, ${background}99, ${background}ee)` }}
            />
          </>
        )}
      </div>

      <div className={`flex flex-col gap-6 p-6 sm:p-10 ${isCinematico ? 'min-h-[420px] justify-end' : ''} ${align}`}>
        <Reveal animationStyle={design.animationStyle}>
          <div className={`flex flex-col gap-2 ${align}`}>
            {design.heroTagline && (
              <p
                className="text-xs sm:text-sm uppercase tracking-[0.2em]"
                style={{ color: primary, fontFamily: `'${bodyFont}', sans-serif` }}
              >
                {design.heroTagline}
              </p>
            )}
            <h1
              className="text-3xl sm:text-4xl font-medium leading-tight"
              style={{ fontFamily: `'${headingFont}', serif` }}
            >
              {event.title}
            </h1>
            <div className="flex items-center gap-2 text-sm opacity-80">
              <CalendarDays size={16} />
              {formatDate(event.date)}
              <span className="opacity-40">·</span>
              {event.type}
            </div>
            {event.welcomeMessage && (
              <p className="mt-2 max-w-md text-sm italic opacity-90">"{event.welcomeMessage}"</p>
            )}
          </div>
        </Reveal>

        {(event.time || event.venueName || event.address) && (
          <Reveal animationStyle={design.animationStyle} delay={0.1}>
            <div
              className="space-y-3 rounded-xl p-4"
              style={{ backgroundColor: `${primary}14`, border: `1px solid ${primary}30` }}
            >
              {event.time && (
                <div className="flex items-center gap-2 text-sm">
                  <Clock size={16} style={{ color: primary }} className="shrink-0" />
                  {event.time}
                </div>
              )}
              {(event.venueName || event.address) && (
                <div className="flex items-start gap-2 text-sm">
                  <MapPin size={16} style={{ color: primary }} className="shrink-0 mt-0.5" />
                  <div>
                    {event.venueName && <p className="font-medium">{event.venueName}</p>}
                    {event.address && <p className="opacity-70">{event.address}</p>}
                  </div>
                </div>
              )}
              {event.address && (
                <div className="space-y-2">
                  <iframe
                    title="Ubicación del evento"
                    src={mapsEmbedUrl(event.address)}
                    className="h-40 w-full rounded-lg border-0"
                    loading="lazy"
                  />
                  <a
                    href={mapsSearchUrl(event.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs hover:underline"
                    style={{ color: primary }}
                  >
                    <ExternalLink size={13} />
                    Abrir en Google Maps
                  </a>
                </div>
              )}
              {event.dressCode && (
                <div className="flex items-center gap-2 text-sm">
                  <Shirt size={16} style={{ color: primary }} className="shrink-0" />
                  {event.dressCode}
                </div>
              )}
              {event.giftRegistry && (
                <div className="flex items-center gap-2 text-sm">
                  <Gift size={16} style={{ color: primary }} className="shrink-0" />
                  {event.giftRegistry}
                </div>
              )}
            </div>
          </Reveal>
        )}

        {guestName && (
          <Reveal animationStyle={design.animationStyle} delay={0.15}>
            <p className="text-sm opacity-90">
              Hola, <span className="font-medium">{guestName}</span>
            </p>
          </Reveal>
        )}

        {children && (
          <Reveal animationStyle={design.animationStyle} delay={0.2}>
            {children}
          </Reveal>
        )}
      </div>
    </div>
  );
}
