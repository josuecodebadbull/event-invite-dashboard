// Extrae el código de invitado de un texto escaneado. Acepta la URL completa
// del micrositio (lo normal, ya que el QR codifica esa URL) y, como
// respaldo, un código "crudo" por si algún lector externo solo lee el texto.
export function extractInviteCode(scannedText: string, eventId: string): string | null {
  try {
    const url = new URL(scannedText);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'invite' && parts[1] === eventId && parts[2]) {
      return parts[2];
    }
    return null;
  } catch {
    return /^[A-Z0-9]{6,10}$/.test(scannedText) ? scannedText : null;
  }
}
