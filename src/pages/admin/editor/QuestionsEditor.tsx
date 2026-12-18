import { useLayoutEffect, useRef, useState } from 'react';
import { AddButton, ChoiceCard, ChoiceGroup, DragHandle, Field, FieldError, INPUT, RemoveButton, Switch, moveItem } from './fields';
import type { QuestionDraft } from './types';

const TYPES: Array<{ id: QuestionDraft['tipo']; label: string; text: string }> = [
  { id: 'seleccion_unica', label: 'Elegir una', text: 'Marca una sola opción de la lista.' },
  { id: 'seleccion_multiple', label: 'Elegir varias', text: 'Puede marcar más de una opción.' },
  { id: 'texto', label: 'Escribir', text: 'Responde con sus propias palabras.' },
];

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

/** Opciones repetidas de una pregunta (sin distinguir mayúsculas). */
export function repeatedOptions(options: string[]): string[] {
  const seen = new Set<string>();
  return options.filter((option) => {
    const key = normalize(option);
    if (!key) return false;
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
}

/** Problema de una pregunta, o '' si está lista. */
export function questionError(question: QuestionDraft): string {
  if (!question.texto.trim()) return 'Escribe la pregunta.';
  if (question.tipo === 'texto') return '';
  if (question.opciones.filter((option) => option.trim()).length < 2) return 'Agrega al menos dos opciones.';
  const repeated = repeatedOptions(question.opciones);
  return repeated.length ? `La opción «${repeated[0].trim()}» está repetida.` : '';
}

function summary(question: QuestionDraft) {
  const type = TYPES.find((item) => item.id === question.tipo)!.label;
  const options = question.opciones.filter((option) => option.trim()).length;
  return [type, question.tipo !== 'texto' && `${options} ${options === 1 ? 'opción' : 'opciones'}`, question.requerida ? 'Obligatoria' : 'Opcional'].filter(Boolean).join(' · ');
}

export default function QuestionsEditor({ questions, setQuestions, loading, showErrors }: {
  questions: QuestionDraft[];
  setQuestions: React.Dispatch<React.SetStateAction<QuestionDraft[]>>;
  loading: boolean;
  showErrors: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(() => (showErrors ? questions.find(questionError)?.id : null) ?? (questions.length === 1 ? questions[0].id : null));
  const [removed, setRemoved] = useState<{ question: QuestionDraft; index: number } | null>(null);
  const update = (id: string, change: Partial<QuestionDraft>) => setQuestions((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

  function add() {
    const id = crypto.randomUUID();
    setQuestions((current) => [...current, { id, texto: '', tipo: 'seleccion_unica', opciones: [], requerida: true }]);
    setOpenId(id);
    setRemoved(null);
  }

  if (loading) return <p role="status" className="text-sm" style={{ color: 'var(--color-admin-muted)' }}>Cargando preguntas…</p>;

  return (
    <div className="space-y-4">
      {questions.length === 0 && !removed && (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm" style={{ borderColor: 'var(--color-admin-border)', color: 'var(--color-admin-muted)' }}>
          No hay preguntas adicionales. El formulario ya pide nombres, apellidos, celular, cumpleaños y distrito.
        </p>
      )}

      <ol className="space-y-3">
        {questions.map((question, index) => {
          const open = openId === question.id;
          const error = showErrors ? questionError(question) : '';
          const name = question.texto.trim() || 'Pregunta sin texto';
          return (
            <li key={question.id} data-sort="question" data-index={index} className="ed-row rounded-xl border" style={error ? { borderColor: 'var(--color-admin-danger)' } : undefined}>
              <div className="flex items-center gap-1 p-2 sm:p-3">
                {questions.length > 1 && <DragHandle group="question" index={index} count={questions.length} label={name} onMove={(from, to) => setQuestions((current) => moveItem(current, from, to))} />}
                <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : question.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug" style={{ color: 'var(--color-admin-text)' }}>{name}</span>
                    <span className="mt-0.5 block text-[13px]" style={{ color: 'var(--color-admin-muted)' }}>{summary(question)}</span>
                  </span>
                  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 transition-transform" style={{ transform: open ? 'rotate(180deg)' : 'none', color: 'var(--color-admin-muted)' }} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>
                <RemoveButton label={`Quitar pregunta: ${name}`} onClick={() => { setRemoved({ question, index }); setQuestions((current) => current.filter((item) => item.id !== question.id)); }} />
              </div>
              {error && <div className="px-4 pb-3"><FieldError>{error}</FieldError></div>}
              {open && (
                <div className="space-y-6 border-t p-4 sm:p-5" style={{ borderColor: 'var(--color-admin-border)' }}>
                  <Field label="Pregunta">
                    <input value={question.texto} autoFocus={!question.texto} onChange={(event) => update(question.id, { texto: event.target.value })} placeholder="Ej.: ¿Cómo te enteraste del sorteo?" className={INPUT} />
                  </Field>
                  <ChoiceGroup label="¿Cómo se responde?" columns="sm:grid-cols-3">
                    {TYPES.map((type) => <ChoiceCard key={type.id} active={question.tipo === type.id} title={type.label} text={type.text} onSelect={() => update(question.id, { tipo: type.id })} />)}
                  </ChoiceGroup>
                  {question.tipo !== 'texto' && <OptionsEditor options={question.opciones} onChange={(opciones) => update(question.id, { opciones })} />}
                  <Switch checked={question.requerida} label="Es obligatorio responderla" onChange={(requerida) => update(question.id, { requerida })} />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {removed && (
        <p role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2 text-sm" style={{ background: 'var(--color-admin-neutral-bg)', color: 'var(--color-admin-text)' }}>
          Quitaste «{removed.question.texto.trim() || 'Pregunta sin texto'}».
          <button type="button" onClick={() => { setQuestions((current) => [...current.slice(0, removed.index), removed.question, ...current.slice(removed.index)]); setRemoved(null); }} className="min-h-10 px-2 font-semibold underline underline-offset-2">Deshacer</button>
        </p>
      )}
      <AddButton onClick={add}>Agregar pregunta</AddButton>
    </div>
  );
}

type Option = { id: string; text: string };
const toOption = (text: string): Option => ({ id: crypto.randomUUID(), text });

/** Lista de opciones: una por fila. Enter agrega la siguiente y pegar varias líneas crea varias filas. */
function OptionsEditor({ options, onChange }: { options: string[]; onChange: (options: string[]) => void }) {
  const [items, setItems] = useState<Option[]>(() => (options.length ? options : ['', '']).map(toOption));
  const [bulk, setBulk] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  /** Siempre la lista más reciente: al arrastrar llegan varios movimientos antes de volver a dibujar. */
  const latest = useRef(items);
  const pendingFocus = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    list.current?.querySelector<HTMLInputElement>(`[data-option="${pendingFocus.current}"]`)?.focus();
    pendingFocus.current = null;
  });
  const repeated = new Set(repeatedOptions(items.map((item) => item.text)).map(normalize));
  const filled = items.filter((item) => item.text.trim()).length;

  function update(next: Option[], focusId?: string) {
    latest.current = next;
    pendingFocus.current = focusId ?? null;
    setItems(next);
    onChange(next.map((item) => item.text));
  }
  function insertAfter(index: number, texts: string[]) {
    const added = texts.map(toOption);
    update([...items.slice(0, index + 1), ...added, ...items.slice(index + 1)], added[added.length - 1].id);
  }
  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const next = items[index + 1];
      if (next && !next.text.trim()) update([...items], next.id);
      else if (items[index].text.trim()) insertAfter(index, ['']);
    } else if (event.key === 'Backspace' && !items[index].text && items.length > 1) {
      event.preventDefault();
      update(items.filter((_, position) => position !== index), items[index === 0 ? 1 : index - 1].id);
    }
  }
  function onPaste(event: React.ClipboardEvent<HTMLInputElement>, index: number) {
    const lines = event.clipboardData.getData('text').split(/[\r\n\t]+/).map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) return;
    event.preventDefault();
    if (items[index].text.trim()) { insertAfter(index, lines); return; }
    const added = lines.map(toOption);
    update([...items.slice(0, index), ...added, ...items.slice(index + 1)], added[added.length - 1].id);
  }
  function addBulk() {
    const lines = (bulk ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length) update([...items.filter((item) => item.text.trim()), ...lines.map(toOption)]);
    setBulk(null);
  }

  return (
    <div>
      <p className="text-sm font-semibold" style={{ color: 'var(--color-admin-text)' }}>Opciones <span className="font-normal" style={{ color: 'var(--color-admin-muted)' }}>({filled})</span></p>
      <p className="mt-0.5 text-[13px]" style={{ color: 'var(--color-admin-muted)' }}>Una por fila. Presiona Enter para agregar la siguiente.</p>
      <ol ref={list} className="mt-2.5 space-y-1.5">
        {items.map((item, index) => {
          const isRepeated = repeated.has(normalize(item.text));
          return (
            <li key={item.id} data-sort="option" data-index={index} className="ed-row-plain rounded-lg">
              <div className="flex items-center gap-1">
                <DragHandle group="option" index={index} count={items.length} label={item.text || `opción ${index + 1}`} onMove={(from, to) => update(moveItem(latest.current, from, to))} />
                <input
                  data-option={item.id}
                  aria-label={`Opción ${index + 1}`}
                  aria-invalid={isRepeated}
                  value={item.text}
                  placeholder={`Opción ${index + 1}`}
                  onChange={(event) => update(items.map((other) => (other.id === item.id ? { ...other, text: event.target.value } : other)))}
                  onKeyDown={(event) => onKeyDown(event, index)}
                  onPaste={(event) => onPaste(event, index)}
                  className={INPUT}
                />
                <RemoveButton label={`Quitar opción ${item.text || index + 1}`} onClick={() => update(items.filter((other) => other.id !== item.id))} />
              </div>
              {isRepeated && <div className="pl-8"><FieldError>Esta opción está repetida.</FieldError></div>}
            </li>
          );
        })}
      </ol>
      {bulk === null ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <AddButton onClick={() => insertAfter(items.length - 1, [''])}>Agregar opción</AddButton>
          <button type="button" onClick={() => setBulk('')} className="min-h-11 text-sm font-medium underline underline-offset-2" style={{ color: 'var(--color-admin-muted)' }}>Pegar una lista</button>
        </div>
      ) : (
        <div className="mt-4 rounded-xl p-4" style={{ background: 'var(--color-admin-bg)' }}>
          <Field label="Pega o escribe tu lista" hint="Cada línea será una opción.">
            <textarea rows={5} autoFocus value={bulk} onChange={(event) => setBulk(event.target.value)} className={`${INPUT} resize-y`} />
          </Field>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={addBulk} disabled={!bulk.trim()} className="ed-primary min-h-10 rounded-lg px-4 text-sm font-semibold disabled:opacity-50">Agregar a la lista</button>
            <button type="button" onClick={() => setBulk(null)} className="ed-secondary min-h-10 rounded-lg border px-4 text-sm font-medium">Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
