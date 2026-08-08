export type EventTier = 'basico' | 'medio' | 'premium';

export const TIER_PRICES: Record<EventTier, number> = { basico: 299, medio: 599, premium: 999 };
export const TIER_LABELS: Record<EventTier, string> = { basico: 'Básico', medio: 'Medio', premium: 'Premium' };

export const TIER_FEATURES: Record<EventTier, string[]> = {
  basico: [
    'Crear evento (manual o con chat de IA)',
    'Micrositio con RSVP, mapa, código de vestimenta y mesa de regalos',
    'Gestión de invitados e importación por CSV',
    'QR de acceso por invitado + escáner en la puerta',
    '1 miembro de personal invitado',
  ],
  medio: [
    'Todo lo del plan Básico',
    'Mesas: asignación de invitados por arrastrar y soltar',
    'Galería colaborativa de fotos + modo kiosko',
    'Asistente IA con preguntas sobre tus invitados y mesas',
    'Editar el evento conversando con la IA',
    'Personal de escaneo ilimitado',
  ],
  premium: [
    'Todo lo del plan Medio',
    'Diseñador Premium con IA: micrositio 100% personalizado, con animaciones',
  ],
};

export const TIER_BADGE_CLASS: Record<EventTier, string> = {
  basico: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  medio: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
  premium: 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 border-amber-500/40',
};

// Orden de "incluye todo lo anterior" para gating de funciones por evento.
const TIER_RANK: Record<EventTier, number> = { basico: 0, medio: 1, premium: 2 };

export function tierAtLeast(tier: EventTier | undefined, min: EventTier): boolean {
  if (!tier) return false;
  return TIER_RANK[tier] >= TIER_RANK[min];
}
