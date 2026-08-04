import type { PremiumDesign } from './design';
import type { EventTier } from './tier';

export type EventType = 'Boda' | 'XV Años' | 'Graduación' | 'Otro';

export type EventStatus = 'draft' | 'published' | 'archived';

export interface EventDoc {
  id: string;
  title: string;
  date: string; // formato YYYY-MM-DD
  type: EventType;
  ownerId: string;
  status: EventStatus;
  tier: EventTier; // Plan pagado que se asignó al crear el evento (ver createPaidEvent)
  welcomeMessage?: string; // Mensaje de bienvenida del micrositio, redactado por el asistente de IA
  coverImageUrl?: string; // Foto de portada del micrositio
  time?: string; // Hora del evento, texto libre (ej. "5:00 PM")
  venueName?: string; // Nombre del lugar o salón
  address?: string; // Dirección completa, usada para generar el mapa
  dressCode?: string; // Código de vestimenta
  giftRegistry?: string; // Detalles de la mesa de regalos
  premiumDesign?: PremiumDesign; // Diseño Premium generado por IA para el micrositio
}
