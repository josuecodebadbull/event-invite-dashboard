import type { BodyFont, HeadingFont } from '../types/design';

// Nunca construir URLs de Google Fonts a partir de texto libre generado por
// IA: solo estas entradas de lista blanca pueden cargarse en la página.
const FONT_URL_SEGMENTS: Record<HeadingFont | BodyFont, string> = {
  'Playfair Display': 'Playfair+Display:wght@400;500;600;700',
  'Cormorant Garamond': 'Cormorant+Garamond:wght@400;500;600;700',
  Marcellus: 'Marcellus',
  'Bodoni Moda': 'Bodoni+Moda:wght@400;500;600;700',
  Italiana: 'Italiana',
  Cinzel: 'Cinzel:wght@400;500;600;700',
  Inter: 'Inter:wght@400;500;600',
  Poppins: 'Poppins:wght@400;500;600',
  Montserrat: 'Montserrat:wght@400;500;600',
  Raleway: 'Raleway:wght@400;500;600',
  Lato: 'Lato:wght@400;700',
  'Nunito Sans': 'Nunito+Sans:wght@400;600',
};

const loadedFonts = new Set<string>();

export function loadGoogleFont(fontName: string) {
  const segment = FONT_URL_SEGMENTS[fontName as HeadingFont | BodyFont];
  if (!segment || loadedFonts.has(fontName)) return;
  loadedFonts.add(fontName);

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${segment}&display=swap`;
  document.head.appendChild(link);
}
