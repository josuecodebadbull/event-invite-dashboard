// Enlaces de Google Maps a partir de una dirección de texto libre, sin
// necesitar una API key: ambos endpoints aceptan una búsqueda simple.
export function mapsSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function mapsEmbedUrl(address: string): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;
}
