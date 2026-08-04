export const HEADING_FONTS = [
  'Playfair Display',
  'Cormorant Garamond',
  'Marcellus',
  'Bodoni Moda',
  'Italiana',
  'Cinzel',
] as const;

export const BODY_FONTS = ['Inter', 'Poppins', 'Montserrat', 'Raleway', 'Lato', 'Nunito Sans'] as const;

export const LAYOUT_VARIANTS = ['clasico', 'editorial', 'cinematico'] as const;
export const ANIMATION_STYLES = ['elegante', 'vibrante', 'dramatico'] as const;
export const BACKGROUND_TREATMENTS = ['overlay-foto', 'gradiente-abstracto', 'kenburns-foto'] as const;

export type HeadingFont = (typeof HEADING_FONTS)[number];
export type BodyFont = (typeof BODY_FONTS)[number];
export type LayoutVariant = (typeof LAYOUT_VARIANTS)[number];
export type AnimationStyle = (typeof ANIMATION_STYLES)[number];
export type BackgroundTreatment = (typeof BACKGROUND_TREATMENTS)[number];

// Lenguaje de diseño acotado: Claude nunca genera HTML/CSS/JS, solo elige
// estos valores paramétricos y el frontend los interpreta con componentes
// ya escritos. Ver funciones/src/index.ts (designInvitation) para el porqué.
export interface PremiumDesign {
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  headingFont: HeadingFont | '';
  bodyFont: BodyFont | '';
  layoutVariant: LayoutVariant | '';
  animationStyle: AnimationStyle | '';
  backgroundTreatment: BackgroundTreatment | '';
  heroTagline: string;
  sceneDescription: string;
  ready?: boolean;
}

export const EMPTY_DESIGN: PremiumDesign = {
  primaryColor: '',
  backgroundColor: '',
  textColor: '',
  headingFont: '',
  bodyFont: '',
  layoutVariant: '',
  animationStyle: '',
  backgroundTreatment: '',
  heroTagline: '',
  sceneDescription: '',
  ready: false,
};
