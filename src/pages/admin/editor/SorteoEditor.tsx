import { useEffect, useRef, useState } from 'react';
import { BRANDS, brandOf } from '../../../assets/raffleLogos';
import { hasCoordinates, loadBusinesses, type Business } from '../../../lib/businesses';
import { TEMPLATE_OPTIONS } from '../../../templates/registry';
import { ChoiceCard, ChoiceGroup, Field, INPUT } from './fields';
import PrizesEditor, { readPrizes } from './PrizesEditor';
import QuestionsEditor, { questionError } from './QuestionsEditor';
import type { QuestionDraft, RaffleForm, RaffleStatus } from './types';

type SectionId = 'info' | 'fechas' | 'premios' | 'preguntas' | 'diseno' | 'acceso';
type Errors = Partial<Record<'nombre' | 'fechaInicio' | 'fechaFin' | 'negocio' | 'preguntas', string>>;

const SECTIONS: Array<{ id: SectionId; title: string; intro: string; fields: Array<keyof Errors> }> = [
  { id: 'info', title: 'Título y descripción', intro: 'Lo primero que lee la persona al abrir el sorteo.', fields: ['nombre'] },
  { id: 'fechas', title: 'Fechas y estado', intro: 'Cuándo se puede participar y si el sorteo ya es visible.', fields: ['fechaInicio', 'fechaFin'] },
  { id: 'premios', title: 'Premios', intro: 'Agrega un premio por puesto. El número se pone solo.', fields: [] },
  { id: 'preguntas', title: 'Preguntas', intro: 'Preguntas extra, además de los datos de la persona.', fields: ['preguntas'] },
  { id: 'diseno', title: 'Negocio y diseño', intro: 'El logo y los colores que verán los participantes.', fields: ['negocio'] },
  { id: 'acceso', title: 'Quién participa', intro: 'Abierto a todos o solo para quienes están en el local.', fields: [] },
];

const STATUSES: Array<{ id: RaffleStatus; label: string; text: string }> = [
  { id: 'pendiente', label: 'Borrador', text: 'Nadie puede verlo todavía.' },
  { id: 'activo', label: 'Publicado', text: 'Visible y recibe participantes dentro de las fechas.' },
  { id: 'finalizado', label: 'Finalizado', text: 'Ya no recibe participantes.' },
];

function validate(form: RaffleForm, questions: QuestionDraft[]): Errors {
  const errors: Errors = {};
  if (!form.nombre.trim()) errors.nombre = 'Escribe el título del sorteo.';
  if (!form.fechaInicio) errors.fechaInicio = 'Elige la fecha de inicio.';
  if (!form.fechaFin) errors.fechaFin = 'Elige la fecha de cierre.';
  else if (form.fechaInicio && form.fechaFin < form.fechaInicio) errors.fechaFin = 'El cierre no puede ser antes del inicio.';
  if (!brandOf(form.imagenUrl)) errors.negocio = 'Elige si el sorteo es de Umaru o de Las Flores.';
  if (questions.some(questionError)) errors.preguntas = 'Hay preguntas por completar.';
  return errors;
}

const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });

function durationText(form: RaffleForm) {
  if (!form.fechaInicio || !form.fechaFin || form.fechaFin < form.fechaInicio) return '';
  const days = Math.round((Date.parse(form.fechaFin) - Date.parse(form.fechaInicio)) / 86_400_000) + 1;
  return `Se podrá participar durante ${days} ${days === 1 ? 'día' : 'días'}, incluido el día de cierre.`;
}

function formatFileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Editor de un sorteo: un índice con el resumen de cada sección y una sola sección a la vista. */
export default function SorteoEditor({ form, setForm, questions, setQuestions, questionsLoading, background, saving, editing, dirty, canSave, onSave, onCancel }: {
  form: RaffleForm;
  setForm: React.Dispatch<React.SetStateAction<RaffleForm>>;
  questions: QuestionDraft[];
  setQuestions: React.Dispatch<React.SetStateAction<QuestionDraft[]>>;
  questionsLoading: boolean;
  background: { preview: string; originalSize: number | null; compressedSize: number | null; compressing: boolean; onFile: (file: File | undefined) => void; onClear: () => void };
  saving: boolean;
  editing: boolean;
  dirty: boolean;
  canSave: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [section, setSection] = useState<SectionId>('info');
  const [showErrors, setShowErrors] = useState(false);
  const top = useRef<HTMLElement>(null);
  const errors = validate(form, questions);
  const visible = showErrors ? errors : {};
  const index = SECTIONS.findIndex((item) => item.id === section);
  const current = SECTIONS[index];
  const next = SECTIONS[index + 1];
  const set = <K extends keyof RaffleForm>(key: K, value: RaffleForm[K]) => setForm((previous) => ({ ...previous, [key]: value }));

  const prizeCount = readPrizes(form.premioNombre).rows.length;
  const summaries: Record<SectionId, string> = {
    info: form.nombre.trim() || 'Sin título',
    fechas: form.fechaInicio && form.fechaFin ? `${shortDate(form.fechaInicio)} – ${shortDate(form.fechaFin)} · ${STATUSES.find((item) => item.id === form.estado)!.label}` : 'Sin fechas',
    premios: prizeCount ? `${prizeCount} ${prizeCount === 1 ? 'premio' : 'premios'}` : 'Sin premios',
    preguntas: questionsLoading ? 'Cargando…' : questions.length ? `${questions.length} ${questions.length === 1 ? 'pregunta' : 'preguntas'}` : 'Sin preguntas',
    diseno: [brandOf(form.imagenUrl)?.label ?? 'Sin negocio', TEMPLATE_OPTIONS.find((item) => item.id === form.tipo)?.label].filter(Boolean).join(' · '),
    acceso: form.soloEnLocal ? 'Solo en el local' : 'Cualquier persona',
  };
  const hasError = (id: SectionId) => SECTIONS.find((item) => item.id === id)!.fields.some((field) => visible[field]);

  function go(id: SectionId) {
    setSection(id);
    top.current?.scrollIntoView({ block: 'start' });
  }
  function save() {
    const failing = SECTIONS.find((item) => item.fields.some((field) => errors[field]));
    if (failing) { setShowErrors(true); go(failing.id); return; }
    onSave();
  }

  const busy = saving || background.compressing;
  const saveLabel = background.compressing ? 'Optimizando imagen…' : saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear sorteo';
  const actions = (
    <>
      <button type="button" onClick={save} disabled={busy || questionsLoading || !canSave || (editing && !dirty)} className="ed-primary min-h-11 flex-1 rounded-lg px-5 text-sm font-semibold disabled:opacity-50 lg:w-full">{saveLabel}</button>
      <button type="button" onClick={onCancel} disabled={busy} className="ed-secondary min-h-11 rounded-lg border px-5 text-sm font-medium disabled:opacity-50 lg:w-full">Cancelar</button>
    </>
  );

  return (
    <section ref={top} className="animate-fade-in scroll-mt-4" aria-label={editing ? 'Editar sorteo' : 'Nuevo sorteo'}>
      <div className="grid gap-4 lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="min-w-0 lg:sticky lg:top-0">
          <nav aria-label="Secciones del sorteo" className="ed-nav flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-2xl lg:border lg:p-2">
            {SECTIONS.map((item) => (
              <button key={item.id} type="button" aria-current={item.id === section ? 'true' : undefined} onClick={(event) => { event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' }); setSection(item.id); }} className="ed-nav-item shrink-0 rounded-full border px-4 py-2 text-left lg:w-full lg:rounded-xl lg:border-transparent lg:px-3 lg:py-2.5">
                <span className="flex items-center gap-2 whitespace-nowrap text-sm font-semibold">
                  <span className="lg:flex-1">{item.title}</span>
                  {hasError(item.id) && <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: 'var(--color-admin-danger)' }} aria-label="Falta completar">!</span>}
                </span>
                <span className="mt-0.5 hidden truncate text-[13px] lg:block" style={{ color: 'var(--color-admin-muted)' }}>{summaries[item.id]}</span>
              </button>
            ))}
          </nav>
          <div className="mt-4 hidden space-y-2 lg:block">
            <p role="status" className="px-1 text-[13px]" style={{ color: dirty ? 'var(--color-admin-warning)' : 'var(--color-admin-muted)' }}>{dirty ? 'Tienes cambios sin guardar.' : editing ? 'No hay cambios por guardar.' : 'Completa las secciones y crea el sorteo.'}</p>
            {actions}
          </div>
        </div>

        <div className="rounded-2xl border p-5 sm:p-7" style={{ background: 'var(--color-admin-card)', borderColor: 'var(--color-admin-border)' }}>
          <h2 className="font-display text-xl font-semibold" style={{ color: 'var(--color-admin-text)' }}>{current.title}</h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--color-admin-muted)' }}>{current.intro}</p>

          <div className="mt-6 space-y-7">
            {section === 'info' && <>
              <Field label="Título" error={visible.nombre}><input value={form.nombre} onChange={(event) => set('nombre', event.target.value)} className={INPUT} /></Field>
              <Field label="Descripción" optional hint="Una o dos frases que animen a participar."><textarea rows={4} value={form.descripcion} onChange={(event) => set('descripcion', event.target.value)} className={`${INPUT} resize-y`} /></Field>
            </>}

            {section === 'fechas' && <>
              <div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Empieza" error={visible.fechaInicio}><input type="date" max="9999-12-31" value={form.fechaInicio} onChange={(event) => set('fechaInicio', event.target.value)} className={INPUT} /></Field>
                  <Field label="Termina" error={visible.fechaFin}><input type="date" max="9999-12-31" value={form.fechaFin} onChange={(event) => set('fechaFin', event.target.value)} className={INPUT} /></Field>
                </div>
                {durationText(form) && <p className="mt-2.5 text-[13px]" style={{ color: 'var(--color-admin-muted)' }}>{durationText(form)}</p>}
              </div>
              <ChoiceGroup label="Estado" columns="">
                {STATUSES.map((status) => <ChoiceCard key={status.id} active={form.estado === status.id} title={status.label} text={status.text} onSelect={() => set('estado', status.id)} />)}
              </ChoiceGroup>
            </>}

            {section === 'premios' && <PrizesEditor value={form.premioNombre} onChange={(value) => set('premioNombre', value)} />}
            {section === 'preguntas' && <QuestionsEditor key={String(questionsLoading)} questions={questions} setQuestions={setQuestions} loading={questionsLoading} showErrors={showErrors} />}
            {section === 'diseno' && <DesignSection form={form} set={set} error={visible.negocio} background={background} />}
            {section === 'acceso' && <AccessSection form={form} set={set} />}
          </div>

          {!editing && next && (
            <div className="mt-8 border-t pt-5" style={{ borderColor: 'var(--color-admin-border)' }}>
              <button type="button" onClick={() => go(next.id)} className="ed-secondary min-h-11 rounded-lg border px-5 text-sm font-semibold">Siguiente: {next.title}</button>
            </div>
          )}
          <div className="mt-8 flex gap-3 border-t pt-5 lg:hidden" style={{ borderColor: 'var(--color-admin-border)' }}>{actions}</div>
        </div>
      </div>
    </section>
  );
}

type SetField = <K extends keyof RaffleForm>(key: K, value: RaffleForm[K]) => void;

function DesignSection({ form, set, error, background }: { form: RaffleForm; set: SetField; error?: string; background: Parameters<typeof SorteoEditor>[0]['background'] }) {
  const usesBackground = TEMPLATE_OPTIONS.find((option) => option.id === form.tipo)?.usesBackground;
  return <>
    <ChoiceGroup label="¿De qué negocio es?" error={error}>
      {BRANDS.map((brand) => (
        <ChoiceCard key={brand.id} active={form.imagenUrl === brand.key} title={brand.label} onSelect={() => set('imagenUrl', brand.key)}
          media={<span className="flex h-14 w-24 shrink-0 items-center justify-center rounded-lg bg-white p-1.5"><img src={brand.logo} alt="" className="max-h-full max-w-full object-contain" /></span>} />
      ))}
    </ChoiceGroup>
    <ChoiceGroup label="Diseño de la página" columns="">
      {TEMPLATE_OPTIONS.map((template) => {
        const [bg, title, accent] = template.swatches;
        return (
          <ChoiceCard key={template.id} active={form.tipo === template.id} title={template.label} text={template.description} onSelect={() => set('tipo', template.id)}
            media={<span aria-hidden="true" className="flex h-14 w-14 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border" style={{ background: bg, borderColor: 'var(--color-admin-border)' }}>
              <span className="h-1.5 w-8 rounded-full" style={{ background: title }} />
              <span className="h-1 w-6 rounded-full opacity-60" style={{ background: title }} />
              <span className="mt-0.5 h-2.5 w-7 rounded-full" style={{ background: accent }} />
            </span>} />
        );
      })}
    </ChoiceGroup>
    {usesBackground && <div>
      <Field label="Imagen de fondo" optional hint="Se optimiza sola. Máximo 20 MB.">
        <input type="file" accept="image/*" disabled={background.compressing} onChange={(event) => background.onFile(event.currentTarget.files?.[0])} className={`${INPUT} file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5`} />
      </Field>
      {background.compressing && <p role="status" className="mt-2 text-[13px]" style={{ color: 'var(--color-admin-muted)' }}>Optimizando imagen…</p>}
      {!background.compressing && background.compressedSize !== null && <p className="mt-2 text-[13px]" style={{ color: 'var(--color-admin-muted)' }}>Lista: {formatFileSize(background.compressedSize)}{background.originalSize !== null && ` (antes ${formatFileSize(background.originalSize)})`}</p>}
      {background.preview && <div className="mt-3">
        <img src={background.preview} alt="Vista previa del fondo del sorteo" className="h-44 w-full rounded-xl border object-cover" style={{ borderColor: 'var(--color-admin-border)' }} />
        <button type="button" onClick={background.onClear} disabled={background.compressing} className="mt-1 min-h-10 text-sm font-medium underline underline-offset-2 disabled:opacity-50" style={{ color: 'var(--color-admin-danger)' }}>Quitar imagen</button>
      </div>}
    </div>}
  </>;
}

/** Cualquier persona (por defecto) o solo quienes estén en el local. */
function AccessSection({ form, set }: { form: RaffleForm; set: SetField }) {
  const [businesses, setBusinesses] = useState<Business[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadBusinesses().then(({ businesses: loaded }) => { if (!cancelled) setBusinesses(loaded); });
    return () => { cancelled = true; };
  }, []);
  const brand = brandOf(form.imagenUrl);
  const business = brand && businesses ? businesses.find((item) => item.brand === brand.id) : null;
  return <>
    <ChoiceGroup label="¿Quién puede participar?" columns="">
      <ChoiceCard active={!form.soloEnLocal} title="Cualquier persona" text="Desde cualquier lugar, con el enlace o el QR." onSelect={() => set('soloEnLocal', false)} />
      <ChoiceCard active={form.soloEnLocal} title="Solo en el local" onSelect={() => set('soloEnLocal', true)}
        text={business && hasCoordinates(business) ? `Solo a ${business.radius} m o menos de ${business.name}. El celular pide la ubicación al enviar.` : 'Solo quienes estén cerca del negocio. El celular pide la ubicación al enviar.'} />
    </ChoiceGroup>
    {form.soloEnLocal && !brand && <p className="text-sm" style={{ color: 'var(--color-admin-warning)' }}>Elige el negocio en «Negocio y diseño» para saber qué local usar.</p>}
    {form.soloEnLocal && business && !hasCoordinates(business) && <p className="text-sm" style={{ color: 'var(--color-admin-warning)' }}>{business.name} todavía no tiene coordenadas. Configúralas en Negocios → Datos de los negocios; mientras tanto no se bloqueará a nadie.</p>}
  </>;
}
