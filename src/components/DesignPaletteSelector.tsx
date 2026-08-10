import { useState } from 'react';
import { getPalettesByStyle } from '../utils/designProposals';
import type { DesignStyle, PaletteProposal } from '../types/design';
import { Pipette } from 'lucide-react';

interface DesignPaletteSelectorProps {
  style: DesignStyle;
  selectedPalette: PaletteProposal | null;
  onSelectPalette: (palette: PaletteProposal) => void;
  customPrimaryColor?: string;
  onCustomPrimaryColorChange?: (color: string) => void;
}

export default function DesignPaletteSelector({
  style,
  selectedPalette,
  onSelectPalette,
  customPrimaryColor,
  onCustomPrimaryColorChange,
}: DesignPaletteSelectorProps) {
  const palettes = getPalettesByStyle(style);
  const [showColorPicker, setShowColorPicker] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-zinc-900 mb-2">Selecciona tu paleta</h2>
        <p className="text-zinc-600">Elige colores que representen tu evento</p>
      </div>

      {/* Palettes */}
      <div className="space-y-3">
        {palettes.map((palette) => (
          <button
            key={palette.id}
            onClick={() => onSelectPalette(palette)}
            className={`w-full p-4 rounded-xl border-2 transition-all duration-200 text-left group ${
              selectedPalette?.id === palette.id
                ? 'border-zinc-900 bg-zinc-50'
                : 'border-zinc-200 bg-white hover:border-zinc-400'
            }`}
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1">
                <h3 className="font-semibold text-zinc-900 mb-1">{palette.name}</h3>
                <p className="text-xs text-zinc-600">{palette.description}</p>
              </div>
              {selectedPalette?.id === palette.id && (
                <div className="w-5 h-5 rounded-full bg-zinc-900 flex items-center justify-center flex-shrink-0 ml-2">
                  <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" />
                  </svg>
                </div>
              )}
            </div>

            {/* Color Swatches */}
            <div className="flex gap-2">
              <div
                className="w-12 h-12 rounded-lg border border-zinc-300 shadow-sm"
                style={{ backgroundColor: palette.primaryColor }}
                title="Color primario"
              />
              <div
                className="w-12 h-12 rounded-lg border border-zinc-300 shadow-sm"
                style={{ backgroundColor: palette.backgroundColor }}
                title="Fondo"
              />
              <div
                className="w-12 h-12 rounded-lg border border-zinc-300 shadow-sm"
                style={{ backgroundColor: palette.textColor }}
                title="Texto"
              />
              {palette.accentColor && (
                <div
                  className="w-12 h-12 rounded-lg border border-zinc-300 shadow-sm"
                  style={{ backgroundColor: palette.accentColor }}
                  title="Acento"
                />
              )}
            </div>
          </button>
        ))}
      </div>

      {/* Custom Color */}
      {selectedPalette && (
        <div className="pt-4 border-t border-zinc-200 space-y-4">
          <button
            onClick={() => setShowColorPicker(!showColorPicker)}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-zinc-300 text-zinc-700 hover:bg-zinc-50 transition-colors font-medium"
          >
            <Pipette size={18} />
            Personalizar color primario
          </button>

          {showColorPicker && (
            <div className="flex gap-3 p-4 bg-zinc-50 rounded-lg">
              <input
                type="color"
                value={customPrimaryColor || selectedPalette.primaryColor}
                onChange={(e) => onCustomPrimaryColorChange?.(e.target.value)}
                className="w-16 h-16 rounded-lg cursor-pointer border-2 border-zinc-300"
              />
              <div>
                <p className="text-xs font-medium text-zinc-600 mb-1">Color seleccionado</p>
                <code className="text-sm font-mono text-zinc-700 bg-white px-2 py-1 rounded border border-zinc-300">
                  {customPrimaryColor || selectedPalette.primaryColor}
                </code>
                <p className="text-xs text-zinc-500 mt-2">Mueve el selector para cambiar el color primario</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
