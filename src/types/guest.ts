export type RsvpStatus = 'pending' | 'confirmed' | 'declined';

export interface GuestDoc {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  groupName: string; // Familia/grupo al que pertenece (para el QR compartido)
  passesAssigned: number; // Cuántos pases/acompañantes tiene asignados
  passesUsed: number; // Cuántos pases ya hicieron check-in (escáner de puerta)
  rsvpStatus: RsvpStatus;
  dietaryNotes?: string;
  eventId: string;
  ownerId: string; // uid del organizador dueño del evento
  tableId?: string; // Mesa asignada, si aplica
  inviteCode: string; // Código único para acceder al micrositio sin cuenta
}

export interface GuestFormData {
  fullName: string;
  phone: string;
  email?: string;
  groupName: string;
  passesAssigned: number;
  dietaryNotes?: string;
}
