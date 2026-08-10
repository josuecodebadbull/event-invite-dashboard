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

export const DESIGN_STYLES = ['minimalista', 'elegante', 'futurista', 'luxury', 'retro', 'editorial'] as const;

export type HeadingFont = (typeof HEADING_FONTS)[number];
export type BodyFont = (typeof BODY_FONTS)[number];
export type LayoutVariant = (typeof LAYOUT_VARIANTS)[number];
export type AnimationStyle = (typeof ANIMATION_STYLES)[number];
export type BackgroundTreatment = (typeof BACKGROUND_TREATMENTS)[number];
export type DesignStyle = (typeof DESIGN_STYLES)[number];

export interface PaletteProposal {
  id: string;
  name: string;
  style: DesignStyle;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  accentColor?: string;
  headingFont: HeadingFont;
  bodyFont: BodyFont;
  layoutVariant: LayoutVariant;
  animationStyle: AnimationStyle;
  backgroundTreatment: BackgroundTreatment;
  description: string;
}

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
  style?: DesignStyle;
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
