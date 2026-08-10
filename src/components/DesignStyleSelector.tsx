import { getPaletteDescriptions } from '../utils/designProposals';
import type { DesignStyle } from '../types/design';
import { DESIGN_STYLES } from '../types/design';

interface DesignStyleSelectorProps {
  selectedStyle: DesignStyle | null;
  onSelectStyle: (style: DesignStyle) => void;
}

const STYLE_ICONS: Record<DesignStyle, string> = {
  minimalista: '⬜',
  elegante: '✨',
  futurista: '🚀',
  luxury: '👑',
  retro: '📻',
  editorial: '📰',
};

export default function DesignStyleSelector({ selectedStyle, onSelectStyle }: DesignStyleSelectorProps) {
  const descriptions = getPaletteDescriptions();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-zinc-900 mb-2">Elige tu estilo</h2>
        <p className="text-zinc-600">¿Qué tipo de invitación imaginas?</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {DESIGN_STYLES.map((style) => (
          <button
            key={style}
            onClick={() => onSelectStyle(style)}
            className={`relative p-6 rounded-xl border-2 transition-all duration-200 text-left group ${
              selectedStyle === style
                ? 'border-zinc-900 bg-zinc-50'
                : 'border-zinc-200 bg-white hover:border-zinc-400'
            }`}
          >
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="text-3xl mb-2">{STYLE_ICONS[style]}</p>
                <h3 className="text-lg font-semibold text-zinc-900 capitalize">{style}</h3>
              </div>
              {selectedStyle === style && (
                <div className="w-5 h-5 rounded-full bg-zinc-900 flex items-center justify-center">
                  <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" />
                  </svg>
                </div>
              )}
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed group-hover:text-zinc-700 transition-colors">
              {descriptions[style]}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
