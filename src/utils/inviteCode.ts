// Alfabeto sin 0/O/1/I/L para evitar confusión al leer o transcribir el código.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateInviteCode(length = 8): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function inviteUrl(eventId: string, code: string): string {
  return `${window.location.origin}/invite/${eventId}/${code}`;
}
