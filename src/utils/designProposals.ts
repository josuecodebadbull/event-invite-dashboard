import type { PaletteProposal } from '../types/design';

export const PALETTE_PROPOSALS: PaletteProposal[] = [
  {
    id: 'minimalista-clean',
    name: 'Minimalista Moderno',
    style: 'minimalista',
    primaryColor: '#e5e5e5',
    backgroundColor: '#ffffff',
    textColor: '#1a1a1a',
    accentColor: '#000000',
    headingFont: 'Cinzel',
    bodyFont: 'Inter',
    layoutVariant: 'clasico',
    animationStyle: 'elegante',
    backgroundTreatment: 'gradiente-abstracto',
    description: 'Limpio, luftig y contemporáneo. Perfecto para eventos modernos y corporativos.',
  },
  {
    id: 'elegante-gold',
    name: 'Elegante Dorado',
    style: 'elegante',
    primaryColor: '#d4af37',
    backgroundColor: '#1a1a1a',
    textColor: '#faf6f3',
    accentColor: '#c9a961',
    headingFont: 'Playfair Display',
    bodyFont: 'Raleway',
    layoutVariant: 'clasico',
    animationStyle: 'elegante',
    backgroundTreatment: 'overlay-foto',
    description: 'Sofisticado y lujoso. Dorados y tonos cálidos para eventos de gala.',
  },
  {
    id: 'futurista-cyber',
    name: 'Futurista Neon',
    style: 'futurista',
    primaryColor: '#00d9ff',
    backgroundColor: '#0a0e27',
    textColor: '#ffffff',
    accentColor: '#ff006e',
    headingFont: 'Cinzel',
    bodyFont: 'Poppins',
    layoutVariant: 'cinematico',
    animationStyle: 'vibrante',
    backgroundTreatment: 'gradiente-abstracto',
    description: 'Tech y vibrante. Cian neon con fondos oscuros para eventos innovadores.',
  },
  {
    id: 'luxury-platinum',
    name: 'Luxury Platino',
    style: 'luxury',
    primaryColor: '#c0af7e',
    backgroundColor: '#0d0d0d',
    textColor: '#ffffff',
    accentColor: '#e8e8e8',
    headingFont: 'Bodoni Moda',
    bodyFont: 'Montserrat',
    layoutVariant: 'editorial',
    animationStyle: 'elegante',
    backgroundTreatment: 'kenburns-foto',
    description: 'Exclusivo y premium. Platino y negro profundo para eventos de élite.',
  },
  {
    id: 'retro-warm',
    name: 'Retro Cálido',
    style: 'retro',
    primaryColor: '#d4a574',
    backgroundColor: '#8b5a3c',
    textColor: '#f5e6d3',
    accentColor: '#e8c299',
    headingFont: 'Marcellus',
    bodyFont: 'Lato',
    layoutVariant: 'clasico',
    animationStyle: 'elegante',
    backgroundTreatment: 'overlay-foto',
    description: 'Nostálgico y acogedor. Terracota y mostaza para eventos vintage.',
  },
  {
    id: 'editorial-bold',
    name: 'Editorial Rojo',
    style: 'editorial',
    primaryColor: '#cc0000',
    backgroundColor: '#ffffff',
    textColor: '#000000',
    accentColor: '#ff3333',
    headingFont: 'Cinzel',
    bodyFont: 'Montserrat',
    layoutVariant: 'editorial',
    animationStyle: 'dramatico',
    backgroundTreatment: 'overlay-foto',
    description: 'Bold y statements. Rojo vivo para eventos de impacto visual.',
  },
];

export function getPalettesByStyle(style: string): PaletteProposal[] {
  return PALETTE_PROPOSALS.filter((p) => p.style === style);
}

export function getPaletteById(id: string): PaletteProposal | undefined {
  return PALETTE_PROPOSALS.find((p) => p.id === id);
}

export function getRandomPalette(): PaletteProposal {
  return PALETTE_PROPOSALS[Math.floor(Math.random() * PALETTE_PROPOSALS.length)];
}

export function getPaletteDescriptions(): Record<string, string> {
  return {
    minimalista:
      'Diseño limpio y contemporáneo. Perfecto si prefieres que el evento sea el protagonista sin distracciones visuales.',
    elegante: 'Sofisticación y lujo. Ideal para eventos formales, bodas y celebraciones elegantes.',
    futurista: 'Moderno y vibrante. Para eventos tech, lanzamientos y celebraciones innovadoras.',
    luxury: 'Exclusividad y premium. Para eventos de élite y celebraciones de alto nivel.',
    retro: 'Nostálgico y acogedor. Perfecto para eventos vintage, aniversarios y reuniones especiales.',
    editorial: 'Bold y de impacto. Para eventos que necesitan hacer una declaración visual fuerte.',
  };
}
