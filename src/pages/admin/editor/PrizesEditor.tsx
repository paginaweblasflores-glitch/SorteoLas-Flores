import { useRef, useState } from 'react';
import { AddButton, DragHandle, Field, INPUT, RemoveButton, moveItem } from './fields';

/**
 * Los premios se guardan como un solo texto en `sorteos.premio_nombre`
 * ("1er Puesto: …" por línea) que la página pública interpreta con `parsePrizes`.
 * Aquí se editan como filas y se vuelve a armar ese mismo texto.
 */
type Row = { id: string; name: string; details: string };
type Prizes = { rows: Row[]; note: string; labels: string[]; separator: string; word: string; numbered: boolean };

const HEAD = /^(\d+\s*(?:\.?\s*(?:er|ro|do|to|vo|no|°|º))?\.?\s*(premio|puesto))(\s*[–—:-]?\s*)(.*)$/i;
/** Igual que en la página pública: estas líneas son condiciones, no detalle de un premio. */
const NOTE = /sujet|condici|coordinaci|disponibilidad/i;
const ORDINALS = ['1er', '2do', '3er', '4to', '5to', '6to', '7°', '8vo', '9no'];

const newRow = (name = '', details = ''): Row => ({ id: crypto.randomUUID(), name, details });

export function readPrizes(text: string): Prizes {
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const result: Prizes = { rows: [], note: '', labels: [], separator: ': ', word: 'Puesto', numbered: true };
  const notes: string[] = [];
  for (const line of lines) {
    const head = line.match(HEAD);
    if (head) {
      if (!result.rows.length) { result.word = head[2]; result.separator = head[3].trim() ? head[3] : ': '; }
      result.labels.push(head[1]);
      result.rows.push(newRow(head[4]));
    } else if (NOTE.test(line) || !result.rows.length) notes.push(line);
    else {
      const last = result.rows[result.rows.length - 1];
      last.details = last.details ? `${last.details}\n${line}` : line;
    }
  }
  // Texto libre sin "1er Puesto": se trata como un único premio y se conserva tal cual.
  if (!result.rows.length && lines.length) return { ...result, rows: [newRow(lines[0], lines.slice(1).join('\n'))], numbered: false };
  return { ...result, note: notes.join('\n') };
}

function labelOf(prizes: Prizes, index: number) {
  return prizes.labels[index] ?? `${ORDINALS[index] ?? `${index + 1}°`} ${prizes.word}`;
}

export function writePrizes(prizes: Prizes): string {
  const rows = prizes.rows.filter((row) => row.name.trim() || row.details.trim());
  const clean = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);
  const body = rows.flatMap((row, index) => [
    prizes.numbered ? `${labelOf(prizes, index)}${prizes.separator}${row.name.trim()}` : row.name.trim(),
    ...clean(row.details),
  ]).filter(Boolean);
  const note = clean(prizes.note);
  // Una nota sin palabras como "sujeto a" se tomaría como detalle del último premio: va al inicio.
  return (note.every((line) => NOTE.test(line)) ? [...body, ...note] : [...note, ...body]).join('\n');
}

export default function PrizesEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [prizes, setPrizes] = useState<Prizes>(() => {
    const initial = readPrizes(value);
    return initial.rows.length ? initial : { ...initial, rows: [newRow()] };
  });
  /** Siempre lo más reciente: al arrastrar llegan varios movimientos antes de volver a dibujar. */
  const latest = useRef(prizes);
  const [openDetails, setOpenDetails] = useState<string[]>([]);

  function update(next: Prizes) {
    const numbered = next.numbered || next.rows.length > 1;
    const result = { ...next, numbered };
    latest.current = result;
    setPrizes(result);
    onChange(writePrizes(result));
  }
  const updateRow = (id: string, change: Partial<Row>) => update({ ...prizes, rows: prizes.rows.map((row) => (row.id === id ? { ...row, ...change } : row)) });

  return (
    <div className="space-y-6">
      <ol className="space-y-3">
        {prizes.rows.map((row, index) => {
          const place = labelOf(prizes, index);
          const showDetails = Boolean(row.details) || openDetails.includes(row.id);
          return (
            <li key={row.id} data-sort="prize" data-index={index} className="ed-row rounded-xl border p-3 sm:p-4">
              <div className="flex items-center gap-1.5">
                {prizes.rows.length > 1 && <DragHandle group="prize" index={index} count={prizes.rows.length} label={place} onMove={(from, to) => update({ ...latest.current, rows: moveItem(latest.current.rows, from, to) })} />}
                <span className="flex-1 text-sm font-semibold" style={{ color: 'var(--color-admin-primary-text)' }}>{place}</span>
                <RemoveButton label={`Quitar ${place}`} onClick={() => update({ ...prizes, rows: prizes.rows.filter((item) => item.id !== row.id) })} />
              </div>
              <input aria-label={`Premio del ${place}`} value={row.name} onChange={(event) => updateRow(row.id, { name: event.target.value })} placeholder="Ej.: Almuerzo para 6 personas" className={`${INPUT} mt-1.5`} />
              {showDetails ? (
                <textarea aria-label={`Detalle del ${place}`} rows={2} value={row.details} onChange={(event) => updateRow(row.id, { details: event.target.value })} placeholder="Detalle que se lee debajo del premio" className={`${INPUT} mt-2 resize-y`} />
              ) : (
                <button type="button" onClick={() => setOpenDetails((current) => [...current, row.id])} className="mt-1 min-h-9 text-[13px] font-medium underline underline-offset-2" style={{ color: 'var(--color-admin-muted)' }}>Agregar detalle</button>
              )}
            </li>
          );
        })}
      </ol>
      <AddButton onClick={() => update({ ...prizes, rows: [...prizes.rows, newRow()] })}>Agregar premio</AddButton>
      <Field label="Condiciones" optional hint="Se muestra debajo de los premios. Ej.: sujeto a coordinación previa y disponibilidad.">
        <textarea rows={2} value={prizes.note} onChange={(event) => update({ ...prizes, note: event.target.value })} className={`${INPUT} resize-y`} />
      </Field>
    </div>
  );
}
