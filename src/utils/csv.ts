/**
 * Parser de CSV sin dependencias externas (soporta campos entre comillas,
 * comas y saltos de línea dentro de comillas, y comillas escapadas "").
 *
 * Nota: si más adelante se puede instalar `papaparse`/`xlsx` (SheetJS),
 * conviene migrar a esas librerías para soportar más casos borde y .xlsx.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\r') {
      // ignorado; el salto de línea real lo maneja \n
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows
    .map((r) => r.map((cell) => cell.trim()))
    .filter((r) => r.some((cell) => cell !== ''));
}

const ACCENT_MAP: Record<string, string> = {
  á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n',
  Á: 'a', É: 'e', Í: 'i', Ó: 'o', Ú: 'u', Ü: 'u', Ñ: 'n',
};

export function normalizeHeader(header: string): string {
  const withoutAccents = header
    .split('')
    .map((ch) => ACCENT_MAP[ch] ?? ch)
    .join('');
  return withoutAccents.trim().toLowerCase();
}

export function downloadCsvTemplate() {
  const header = 'nombre,telefono,email,grupo,pases,notas\n';
  const example = 'Ana Torres,+52 55 1234 5678,ana@ejemplo.com,Familia Torres,2,Vegetariana\n';
  const blob = new Blob([header, example], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'plantilla_invitados.csv';
  link.click();
  URL.revokeObjectURL(url);
}
