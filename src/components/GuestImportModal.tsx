import { useState, type ChangeEvent } from 'react';
import { X, Upload, Download, AlertCircle, CheckCircle2 } from 'lucide-react';
import { parseCsv, normalizeHeader, downloadCsvTemplate } from '../utils/csv';
import type { GuestFormData } from '../types/guest';

// Alias aceptados por columna (ya normalizados: sin acentos, en minúsculas)
const COLUMN_ALIASES: Record<keyof GuestFormData, string[]> = {
  fullName: ['nombre', 'nombre completo', 'name', 'fullname'],
  phone: ['telefono', 'phone', 'celular', 'whatsapp', 'numero'],
  email: ['correo', 'email', 'correo electronico'],
  groupName: ['grupo', 'familia', 'group', 'grupo/familia'],
  passesAssigned: ['pases', 'passes', 'acompanantes', 'invitados', 'no. pases'],
  dietaryNotes: ['dieta', 'notas', 'observaciones', 'dietary', 'nota'],
};

interface GuestImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (guests: GuestFormData[]) => Promise<void>;
  submitting: boolean;
  error: string;
}

export default function GuestImportModal({ open, onClose, onImport, submitting, error }: GuestImportModalProps) {
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const [preview, setPreview] = useState<GuestFormData[]>([]);

  if (!open) return null;

  const resetState = () => {
    setFileName('');
    setParseError('');
    setPreview([]);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setParseError('');
    setPreview([]);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const rows = parseCsv(text);
        if (rows.length < 2) {
          setParseError('El archivo no tiene filas de datos (solo encabezado o vacío).');
          return;
        }

        const [headerRow, ...dataRows] = rows;
        const normalizedHeaders = headerRow.map(normalizeHeader);

        const findColumn = (aliases: string[]) =>
          normalizedHeaders.findIndex((h) => aliases.includes(h));

        const columnIndex: Record<keyof GuestFormData, number> = {
          fullName: findColumn(COLUMN_ALIASES.fullName),
          phone: findColumn(COLUMN_ALIASES.phone),
          email: findColumn(COLUMN_ALIASES.email),
          groupName: findColumn(COLUMN_ALIASES.groupName),
          passesAssigned: findColumn(COLUMN_ALIASES.passesAssigned),
          dietaryNotes: findColumn(COLUMN_ALIASES.dietaryNotes),
        };

        const missing: string[] = [];
        if (columnIndex.fullName === -1) missing.push('nombre');
        if (columnIndex.phone === -1) missing.push('telefono');
        if (columnIndex.groupName === -1) missing.push('grupo');

        if (missing.length > 0) {
          setParseError(
            `No encontré la(s) columna(s) requerida(s): ${missing.join(', ')}. Descarga la plantilla para ver el formato esperado.`
          );
          return;
        }

        const mapped: GuestFormData[] = dataRows
          .map((row) => {
            const fullName = row[columnIndex.fullName]?.trim() ?? '';
            const phone = row[columnIndex.phone]?.trim() ?? '';
            const groupName = row[columnIndex.groupName]?.trim() ?? '';
            const email = columnIndex.email >= 0 ? row[columnIndex.email]?.trim() : undefined;
            const dietaryNotes =
              columnIndex.dietaryNotes >= 0 ? row[columnIndex.dietaryNotes]?.trim() : undefined;
            const passesRaw = columnIndex.passesAssigned >= 0 ? row[columnIndex.passesAssigned] : '1';
            const passesAssigned = Math.max(1, parseInt(passesRaw, 10) || 1);

            return { fullName, phone, groupName, email, dietaryNotes, passesAssigned };
          })
          .filter((g) => g.fullName && g.phone && g.groupName);

        if (mapped.length === 0) {
          setParseError('No se pudo interpretar ninguna fila válida del archivo.');
          return;
        }

        setPreview(mapped);
      } catch (err) {
        console.error('Error al leer el CSV:', err);
        setParseError('No se pudo leer el archivo. Verifica que sea un CSV válido.');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmImport = async () => {
    if (preview.length === 0) return;
    await onImport(preview);
    resetState();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl shadow-black/40 p-6 relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={handleClose}
          aria-label="Cerrar"
          className="absolute right-4 top-4 text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <X size={20} />
        </button>

        <h2 className="text-lg font-semibold text-zinc-50 mb-1">Importar invitados (CSV)</h2>
        <p className="text-sm text-zinc-500 mb-4">
          Columnas esperadas: <span className="text-zinc-400">nombre, telefono, grupo</span> (obligatorias),
          email, pases y notas (opcionales).
        </p>

        <button
          type="button"
          onClick={downloadCsvTemplate}
          className="mb-5 inline-flex items-center gap-2 text-sm text-indigo-400 hover:text-indigo-300"
        >
          <Download size={16} />
          Descargar plantilla CSV
        </button>

        <label
          htmlFor="csv-file"
          className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-zinc-700 hover:border-indigo-500/50 rounded-lg py-8 cursor-pointer transition-colors"
        >
          <Upload size={22} className="text-zinc-500" />
          <span className="text-sm text-zinc-400">
            {fileName || 'Haz clic para seleccionar un archivo .csv'}
          </span>
          <input id="csv-file" type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
        </label>

        {parseError && (
          <div className="mt-4 flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            {parseError}
          </div>
        )}

        {preview.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center gap-2 text-sm text-emerald-400 mb-2">
              <CheckCircle2 size={16} />
              {preview.length} invitado(s) listos para importar
            </div>
            <div className="max-h-48 overflow-y-auto border border-zinc-800 rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-zinc-800/60 text-zinc-400 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Nombre</th>
                    <th className="text-left px-3 py-2 font-medium">Teléfono</th>
                    <th className="text-left px-3 py-2 font-medium">Grupo</th>
                    <th className="text-left px-3 py-2 font-medium">Pases</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.slice(0, 8).map((g, idx) => (
                    <tr key={idx} className="border-t border-zinc-800 text-zinc-300">
                      <td className="px-3 py-2">{g.fullName}</td>
                      <td className="px-3 py-2">{g.phone}</td>
                      <td className="px-3 py-2">{g.groupName}</td>
                      <td className="px-3 py-2">{g.passesAssigned}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.length > 8 && (
                <p className="text-xs text-zinc-500 px-3 py-2">
                  ...y {preview.length - 8} más.
                </p>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-6">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors font-medium"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={preview.length === 0 || submitting}
            className="flex-1 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors font-medium shadow-sm shadow-indigo-950/50 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? 'Importando...' : `Importar ${preview.length || ''}`.trim()}
          </button>
        </div>
      </div>
    </div>
  );
}
