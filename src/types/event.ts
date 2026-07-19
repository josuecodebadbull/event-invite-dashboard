export type EventType = 'Boda' | 'XV Años' | 'Graduación' | 'Otro';

export type EventStatus = 'draft' | 'published' | 'archived';

export interface EventDoc {
  id: string;
  title: string;
  date: string; // formato YYYY-MM-DD
  type: EventType;
  ownerId: string;
  status: EventStatus;
}
