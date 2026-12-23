import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { brandOf } from '../../assets/raffleLogos';
import { templateIdFor } from '../../templates/registry';
import type { Sorteo } from '../../data/mockData';
import { compressImageToWebp } from '../../lib/compressImage';
import { supabase } from '../../lib/supabase';
import AdminParticipantes from './Participantes';
import type { RaffleView } from './AdminLayout';
import { readPrizes } from './editor/PrizesEditor';
import SorteoEditor from './editor/SorteoEditor';
import { EMPTY_FORM, type QuestionDraft } from './editor/types';
import { BrandMark, Empty, Icon, Modal, Notice, PageHeader, raffleState, setLeaveGuard, shortRange, SkeletonRows, StateBadge, timeLeft, type RaffleState } from './ui';

type AdminSorteo = Sorteo & {
  slug: string;
  imagen_url: string | null;
  fondo_url: string | null;
  premio_nombre: string | null;
  solo_en_local: boolean;
};

const configuredPublicUrl = import.meta.env.VITE_PUBLIC_SITE_URL?.trim();
const isLocalHost = ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname);
const PUBLIC_BASE_URL = (configuredPublicUrl || (isLocalHost ? '' : window.location.origin)).replace(/\/+$/, '');
const BACKGROUND_BUCKET = 'raffle-backgrounds';
const MAX_BACKGROUND_SIZE = 20 * 1024 * 1024;
const STATUS_LABEL: Record<AdminSorteo['estado'], string> = { activo: 'Publicado', pendiente: 'Borrador', finalizado: 'Finalizado' };

function publicUrl(slug: string) {
  return `${PUBLIC_BASE_URL}/sorteo/${encodeURIComponent(slug)}`;
}

function makeSlug(name: string) {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sorteo';
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

function mapRaffle(row: any): AdminSorteo {
  const count = (value: unknown) => Array.isArray(value) ? Number((value[0] as { count?: number } | undefined)?.count ?? 0) : 0;
  return {
    id: row.id, slug: row.slug, nombre: row.nombre, descripcion: row.descripcion ?? '', tipo: row.tipo ?? '',
    fechaInicio: row.fecha_inicio, fechaFin: row.fecha_fin, estado: row.estado,
    participantes: count(row.participantes), premios: row.premio_nombre ? 1 : 0,
    imagen_url: row.imagen_url, fondo_url: row.fondo_url, premio_nombre: row.premio_nombre, solo_en_local: Boolean(row.solo_en_local),
  };
}

const RAFFLE_BASE = 'id,slug,nombre,descripcion,tipo,fecha_inicio,fecha_fin,estado,imagen_url,premio_nombre,participantes(count)';

function isMissingColumn(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === '42703' || error.code === 'PGRST204'));
}

/** Lee los sorteos; si falta alguna columna nueva en Supabase, reintenta sin ella y avisa. */
async function fetchRaffles() {
  const attempts: Array<{ extra: string; warning: string }> = [
    { extra: ',fondo_url,solo_en_local', warning: '' },
    { extra: ',fondo_url', warning: 'Falta ejecutar la migración supabase/solo_en_local.sql: la opción «solo en el local» no se guardará hasta aplicarla.' },
    { extra: '', warning: 'Faltan columnas nuevas en Supabase (fondo_url y solo_en_local). Ejecuta las migraciones pendientes.' },
  ];
  let lastError: { code?: string; message: string } | null = null;
  for (const attempt of attempts) {
    const { data, error } = await supabase!.from('sorteos').select(RAFFLE_BASE + attempt.extra).order('created_at', { ascending: false });
    if (!error) return { data: (data ?? []) as any[], error: null, warning: attempt.warning, hasSoloEnLocal: attempt.extra.includes('solo_en_local') };
    lastError = error;
    if (!isMissingColumn(error)) break;
  }
  return { data: null, error: lastError, warning: '', hasSoloEnLocal: false };
}


export default function SorteosAdmin({ mode = 'list', initialSelectedId = null, initialView = 'resumen', onOpenRaffle, onCreate }: {
  /** "create": solo el formulario para crear un sorteo. "list": lista y detalle de sorteos. */
  mode?: 'list' | 'create';
  initialSelectedId?: string | null;
  initialView?: RaffleView;
  onOpenRaffle?: (raffleId: string) => void;
  onCreate?: () => void;
} = {}) {
  const [sorteos, setSorteos] = useState<AdminSorteo[]>([]);
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [originalQuestionIds, setOriginalQuestionIds] = useState<string[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  /** Contenido guardado, para saber si hay cambios pendientes. */
  const [baseline, setBaseline] = useState(() => JSON.stringify([EMPTY_FORM, []]));
  const [formKey, setFormKey] = useState(0);
  const [leaveAction, setLeaveAction] = useState<(() => void) | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const editRequest = useRef(0);
  const errorBox = useRef<HTMLParagraphElement>(null);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundPreview, setBackgroundPreview] = useState('');
  const [backgroundOriginalSize, setBackgroundOriginalSize] = useState<number | null>(null);
  const [compressingBackground, setCompressingBackground] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(mode === 'create');
  const [created, setCreated] = useState<{ id: string; nombre: string; estado: AdminSorteo['estado'] } | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [schemaWarning, setSchemaWarning] = useState('');
  const [qrRaffle, setQrRaffle] = useState<AdminSorteo | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminSorteo | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [soloEnLocalAvailable, setSoloEnLocalAvailable] = useState(true);
  const [detailView, setDetailView] = useState<RaffleView>(initialView);
  const [filter, setFilter] = useState<'todos' | RaffleState>('todos');
  const [qrImage, setQrImage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => () => {
    if (backgroundPreview.startsWith('blob:')) URL.revokeObjectURL(backgroundPreview);
  }, [backgroundPreview]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!supabase) return;
      const fetched = await fetchRaffles();
      const data = fetched.data;
      const loadError = fetched.error;
      setSchemaWarning(fetched.warning);
      setSoloEnLocalAvailable(fetched.hasSoloEnLocal);
      if (cancelled) return;
      if (loadError) {
        setError(`No se pudieron cargar sorteos. Error ${loadError.code || 'desconocido'}: ${loadError.message}`);
      }
      else setSorteos((data ?? []).map(mapRaffle));
      setLoading(false);
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!qrRaffle || !PUBLIC_BASE_URL) { setQrImage(''); return; }
    void QRCode.toDataURL(publicUrl(qrRaffle.slug), { width: 360, margin: 2, errorCorrectionLevel: 'H' })
      .then((image) => { if (!cancelled) setQrImage(image); })
      .catch(() => { if (!cancelled) setError('No se pudo generar el código QR.'); });
    return () => { cancelled = true; };
  }, [qrRaffle]);

  const dirty = showForm && (Boolean(backgroundFile) || JSON.stringify([form, questions]) !== baseline);

  useEffect(() => {
    if (error) errorBox.current?.scrollIntoView({ block: 'center' });
  }, [error]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // El menú también pregunta antes de salir con cambios pendientes.
  useEffect(() => {
    if (!dirty) return;
    setLeaveGuard((next) => setLeaveAction(() => next));
    return () => setLeaveGuard(null);
  }, [dirty]);

  /** Ejecuta la acción; si hay cambios sin guardar, primero pregunta. */
  function leave(action: () => void) {
    if (dirty) setLeaveAction(() => action);
    else action();
  }

  function closeForm() {
    editRequest.current += 1;
    setQuestionsLoading(false);
    setBaseline(JSON.stringify([EMPTY_FORM, []]));
    setFormKey((key) => key + 1);
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setBackgroundFile(null);
    setBackgroundPreview('');
    setBackgroundOriginalSize(null);
    setQuestions([]);
    setOriginalQuestionIds([]);
  }

  async function selectBackground(file: File | null) {
    if (!file) {
      setBackgroundFile(null);
      setBackgroundPreview('');
      setBackgroundOriginalSize(null);
      setForm((previous) => ({ ...previous, fondoUrl: '' }));
      return;
    }
    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen.');
      return;
    }
    if (file.size > MAX_BACKGROUND_SIZE) {
      setError('La imagen original no puede superar los 20 MB.');
      return;
    }
    setError('');
    setCompressingBackground(true);
    try {
      const compressedFile = await compressImageToWebp(file);
      setBackgroundFile(compressedFile);
      setBackgroundOriginalSize(file.size);
      setBackgroundPreview(URL.createObjectURL(compressedFile));
    } catch (compressionError) {
      setError(compressionError instanceof Error ? compressionError.message : 'No se pudo comprimir la imagen.');
    } finally {
      setCompressingBackground(false);
    }
  }

  async function editRaffle(raffle: AdminSorteo) {
    if (!supabase) return;
    setError('');
    setSavedNotice(false);
    const request = ++editRequest.current;
    setEditingId(raffle.id);
    const loadedForm = { nombre: raffle.nombre, descripcion: raffle.descripcion, tipo: templateIdFor(raffle), fechaInicio: raffle.fechaInicio, fechaFin: raffle.fechaFin, premioNombre: raffle.premio_nombre ?? '', imagenUrl: brandOf(raffle.imagen_url)?.key ?? '', fondoUrl: raffle.fondo_url ?? '', estado: raffle.estado, soloEnLocal: raffle.solo_en_local };
    setForm(loadedForm);
    setBaseline(JSON.stringify([loadedForm, []]));
    setQuestionsLoading(true);
    setBackgroundFile(null);
    setBackgroundPreview(raffle.fondo_url ?? '');
    setQuestions([]);
    setOriginalQuestionIds([]);
    setShowForm(true);

    const { data, error: questionError } = await supabase.from('sorteo_preguntas')
      .select('id,texto,tipo,opciones,requerida').eq('sorteo_id', raffle.id).eq('activa', true).order('orden');
    if (request !== editRequest.current) return;
    setQuestionsLoading(false);
    if (questionError) { setError('Se abrió el editor, pero no se pudieron cargar las preguntas. Puedes editar los datos del sorteo y volver a intentarlo.'); return; }
    const loadedQuestions = (data ?? []) as QuestionDraft[];
    setOriginalQuestionIds(loadedQuestions.map((item) => item.id));
    setQuestions(loadedQuestions);
    setBaseline(JSON.stringify([loadedForm, loadedQuestions]));
  }

  async function saveRaffle() {
    const isNew = !editingId;
    if (!supabase || !form.nombre.trim() || !form.fechaInicio || !form.fechaFin || form.fechaFin < form.fechaInicio) {
      setError('Completa el título y las fechas; el cierre no puede ser anterior al inicio.');
      return;
    }
    if (!brandOf(form.imagenUrl)) {
      setError('Elige si el sorteo es de Umaru o de Las Flores.');
      return;
    }
    if (questions.some((question) => !question.texto.trim() || (question.tipo !== 'texto' && question.opciones.filter(Boolean).length < 2))) {
      setError('Cada pregunta debe tener texto y las preguntas de selección deben tener al menos dos opciones.');
      return;
    }
    setSaving(true);
    setError('');
    const selectedBrand = brandOf(form.imagenUrl)!;
    const selectedLogo = selectedBrand.key;
    const payload = {
      nombre: form.nombre.trim(), descripcion: form.descripcion.trim(), tipo: form.tipo,
      fecha_inicio: form.fechaInicio, fecha_fin: form.fechaFin, estado: form.estado,
      premio_nombre: form.premioNombre.trim() || null,
      imagen_url: selectedLogo,
      negocio: selectedBrand.negocio,
      ...(form.fondoUrl || editingId ? { fondo_url: form.fondoUrl || null } : {}),
      ...(soloEnLocalAvailable ? { solo_en_local: form.soloEnLocal } : {}),
      premio_descripcion: null,
    };
    const draftPayload = { ...payload, estado: 'pendiente' as const };
    const newSlug = editingId ? null : makeSlug(form.nombre);
    const result = editingId
      ? await supabase.from('sorteos').update(draftPayload).eq('id', editingId).select('id').single()
      : await supabase.from('sorteos').insert({ ...draftPayload, slug: newSlug }).select('id').single();
    if (result.error || !result.data) {
      setSaving(false);
      setError(result.error?.code === '23505' ? 'Ese enlace ya existe. Cambia el título e inténtalo nuevamente.' : 'No se pudo guardar el sorteo. Verifica los permisos y la configuración de Supabase.');
      return;
    }
    const raffleId = result.data.id as string;
    if (newSlug) {
      setSorteos((current) => [{
        id: raffleId,
        slug: newSlug,
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim(),
        tipo: form.tipo,
        fechaInicio: form.fechaInicio,
        fechaFin: form.fechaFin,
        estado: 'pendiente',
        participantes: 0,
        premios: form.premioNombre.trim() ? 1 : 0,
        imagen_url: selectedLogo,
        fondo_url: form.fondoUrl || null,
        premio_nombre: form.premioNombre.trim() || null,
        solo_en_local: form.soloEnLocal,
      }, ...current]);
    }
    if (backgroundFile) {
      const path = `${raffleId}/${crypto.randomUUID()}.webp`;
      const { error: uploadError } = await supabase.storage.from(BACKGROUND_BUCKET).upload(path, backgroundFile, {
        cacheControl: '3600',
        contentType: 'image/webp',
        upsert: false,
      });
      if (uploadError) {
        setEditingId(raffleId);
        setSaving(false);
        setError('El sorteo se guardó, pero no se pudo subir el fondo. Verifica que el bucket raffle-backgrounds esté configurado en Supabase.');
        return;
      }
      const backgroundUrl = supabase.storage.from(BACKGROUND_BUCKET).getPublicUrl(path).data.publicUrl;
      const { error: imageSaveError } = await supabase.from('sorteos').update({ fondo_url: backgroundUrl }).eq('id', raffleId);
      if (imageSaveError) {
        setEditingId(raffleId);
        setSaving(false);
        setError('La imagen se subió, pero no se pudo asociar al sorteo. Verifica la columna fondo_url en Supabase y vuelve a guardar.');
        return;
      }
      setForm((previous) => ({ ...previous, fondoUrl: backgroundUrl }));
      setBackgroundFile(null);
      setBackgroundPreview(backgroundUrl);
    }
    const activeQuestionIds = questions.map((item) => item.id);
    const questionPayload = questions.map((question, index) => ({
      id: question.id, sorteo_id: raffleId, texto: question.texto.trim(), tipo: question.tipo,
      opciones: question.tipo === 'texto' ? [] : question.opciones.map((option) => option.trim()).filter(Boolean),
      requerida: question.requerida, orden: index, activa: true,
    }));
    const questionSave = questionPayload.length ? await supabase.from('sorteo_preguntas').upsert(questionPayload) : { error: null };
    const removedIds = originalQuestionIds.filter((id) => !activeQuestionIds.includes(id));
    const deactivation = removedIds.length ? await supabase.from('sorteo_preguntas').update({ activa: false }).in('id', removedIds) : { error: null };
    if (questionSave.error || deactivation.error) {
      setEditingId(raffleId);
      setSaving(false);
      setError('El sorteo se guardó, pero no se pudieron guardar todas las preguntas. Corrige el problema y vuelve a guardar este formulario.');
      return;
    }
    const { error: statusError } = await supabase.from('sorteos').update({ estado: form.estado }).eq('id', raffleId);
    if (statusError) {
      setEditingId(raffleId);
      setSaving(false);
      setError('El contenido está guardado como borrador, pero no se pudo aplicar el estado elegido. Vuelve a guardar el formulario.');
      return;
    }
    const fetched = await fetchRaffles();
    const data = fetched.data;
    const reloadError = fetched.error;
    setSchemaWarning(fetched.warning);
    setSoloEnLocalAvailable(fetched.hasSoloEnLocal);
    if (!reloadError) setSorteos((data ?? []).map(mapRaffle));
    setSaving(false);
    if (isNew && mode === 'create') setCreated({ id: raffleId, nombre: form.nombre.trim(), estado: form.estado });
    else setSavedNotice(true);
    closeForm();
  }

  async function updateStatus(raffle: AdminSorteo, status: AdminSorteo['estado']) {
    if (!supabase) return;
    const { error: updateError } = await supabase.from('sorteos').update({ estado: status }).eq('id', raffle.id);
    if (updateError) { setError('No se pudo actualizar el estado del sorteo.'); return; }
    setSorteos((current) => current.map((item) => item.id === raffle.id ? { ...item, estado: status } : item));
  }

  async function deleteRaffle(raffle: AdminSorteo) {
    if (!supabase) return;
    setDeleting(true);
    setError('');
    // Borra el sorteo; sus participantes y preguntas se eliminan en cascada en la base de datos.
    const { error: deleteError } = await supabase.from('sorteos').delete().eq('id', raffle.id);
    if (deleteError) {
      setDeleting(false);
      setError('No se pudo eliminar el sorteo. Verifica tu sesión de administrador e inténtalo nuevamente.');
      return;
    }
    // La imagen de fondo subida para este sorteo ya no se usa: se intenta borrar (si falla, no bloquea).
    const marker = `/object/public/${BACKGROUND_BUCKET}/`;
    const backgroundPath = raffle.fondo_url?.includes(marker) ? decodeURIComponent(raffle.fondo_url.split(marker)[1].split('?')[0]) : '';
    if (backgroundPath) await supabase.storage.from(BACKGROUND_BUCKET).remove([backgroundPath]);
    setSorteos((current) => current.filter((item) => item.id !== raffle.id));
    if (editingId === raffle.id) closeForm();
    if (selectedId === raffle.id) setSelectedId(null);
    setDeleting(false);
    setDeleteTarget(null);
  }


  async function copyLink(raffle: AdminSorteo) {
    if (!PUBLIC_BASE_URL) {
      setError('Configura VITE_PUBLIC_SITE_URL para copiar una URL pública completa.');
      return;
    }
    await navigator.clipboard.writeText(publicUrl(raffle.slug));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const selected = sorteos.find((item) => item.id === selectedId) ?? null;
  const stateOf = (item: AdminSorteo) => raffleState(item.estado, item.fechaInicio, item.fechaFin);
  const visible = filter === 'todos' ? sorteos : sorteos.filter((item) => stateOf(item) === filter);
  // Solo se ofrecen los filtros que tienen sorteos.
  const filters = ([['todos', 'Todos'], ['publicado', 'Publicados'], ['programado', 'Programados'], ['borrador', 'Borradores'], ['finalizado', 'Finalizados']] as const)
    .map(([key, label]) => ({ key, label, count: key === 'todos' ? sorteos.length : sorteos.filter((item) => stateOf(item) === key).length }))
    .filter((item) => item.key === 'todos' || item.count > 0 || item.key === filter);
  const editorProps = {
    form, setForm, questions, setQuestions, questionsLoading, saving, dirty, canSave: Boolean(supabase),
    background: {
      preview: backgroundPreview, originalSize: backgroundOriginalSize, compressedSize: backgroundFile?.size ?? null, compressing: compressingBackground,
      onFile: (file: File | undefined) => { if (file) void selectBackground(file); },
      onClear: () => { void selectBackground(null); },
    },
    onSave: () => { void saveRaffle(); }, onCancel: () => leave(closeForm),
  };
  const leaveDialog = leaveAction && (
    <Modal title="¿Salir sin guardar?" onClose={() => setLeaveAction(null)}>
      <p className="note text-sm">Se perderán los cambios que hiciste en este sorteo.</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={() => { leaveAction(); setLeaveAction(null); }} className="btn btn-secondary">Descartar cambios</button>
        <button type="button" autoFocus onClick={() => setLeaveAction(null)} className="btn btn-primary">Seguir editando</button>
      </div>
    </Modal>
  );

  function startNew() {
    closeForm();
    setCreated(null);
    setError('');
    setShowForm(true);
  }

  const messages = <>
    {error && <p ref={errorBox} role="alert" className="notice notice-error">{error}</p>}
    {schemaWarning && <Notice tone="info">{schemaWarning}</Notice>}
    {!supabase && <Notice tone="info">Configura Supabase para administrar sorteos y participantes.</Notice>}
  </>;

  if (mode === 'create') {
    return <div className="space-y-6">
      <PageHeader title="Crear sorteo" />
      {messages}
      {created ? (
        <section className="card p-8 text-center" role="status">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full" style={{ background: 'var(--color-admin-success-bg)', color: 'var(--color-admin-success)' }}><Icon name="check" className="h-6 w-6" /></span>
          <h2 className="mt-4 text-lg font-bold">Sorteo creado</h2>
          <p className="note mt-1 text-sm">«{created.nombre}» quedó guardado como {STATUS_LABEL[created.estado].toLowerCase()}.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {onOpenRaffle && <button type="button" onClick={() => onOpenRaffle(created.id)} className="btn btn-primary">Ver sorteo</button>}
            <button type="button" onClick={startNew} className="btn btn-secondary">Crear otro sorteo</button>
          </div>
        </section>
      ) : (
        <SorteoEditor key={formKey} {...editorProps} editing={false} onCancel={() => leave(startNew)} />
      )}
      {leaveDialog}
    </div>;
  }

  function openRaffle(raffle: AdminSorteo) {
    closeForm();
    setError('');
    setSavedNotice(false);
    setSelectedId(raffle.id);
    setDetailView('resumen');
  }

  const editingSelected = Boolean(selected) && showForm && editingId === selected?.id;
  const selectedState = selected ? stateOf(selected) : null;
  const prizes = selected?.premio_nombre ? readPrizes(selected.premio_nombre) : null;

  return <div className="space-y-6">
    {!selected && <PageHeader title="Sorteos" actions={onCreate && <button type="button" onClick={onCreate} className="btn btn-primary"><Icon name="plus" />Crear sorteo</button>} />}
    {messages}

    {selected ? (
      /* ── Un sorteo ──────────────────────────────────────── */
      <div className="space-y-5">
        <div className="space-y-3">
          <button type="button" onClick={() => leave(() => { closeForm(); setSelectedId(null); })} className="note -ml-1 inline-flex min-h-8 items-center gap-1 text-sm font-medium hover:underline">
            <Icon name="back" className="h-4 w-4" />Todos los sorteos
          </button>
          <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
            <div className="flex min-w-0 items-center gap-4">
              <BrandMark imagenUrl={selected.imagen_url} className="h-14 w-20 max-sm:hidden" />
              <div className="min-w-0">
                <h1 className="text-[26px] font-bold leading-tight">{selected.nombre}</h1>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <StateBadge state={selectedState!} />
                  <span className="note">{[shortRange(selected.fechaInicio, selected.fechaFin), timeLeft(selectedState!, selected.fechaInicio, selected.fechaFin)].filter(Boolean).join(' · ')}</span>
                </p>
              </div>
            </div>
            {!editingSelected && <div className="flex flex-wrap gap-2">
              <a href={publicUrl(selected.slug)} target="_blank" rel="noreferrer" className="btn btn-secondary"><Icon name="external" />Ver página</a>
              <button type="button" onClick={() => void editRaffle(selected)} className="btn btn-primary"><Icon name="edit" />Editar sorteo</button>
            </div>}
          </header>
        </div>

        {savedNotice && <Notice tone="ok">Cambios guardados.</Notice>}

        {editingSelected ? <SorteoEditor key={formKey} {...editorProps} editing /> : <>
          <div role="tablist" aria-label="Secciones del sorteo" className="tabs">
            <button type="button" role="tab" aria-selected={detailView === 'resumen'} onClick={() => setDetailView('resumen')} className="tab">Resumen</button>
            <button type="button" role="tab" aria-selected={detailView === 'participantes'} onClick={() => setDetailView('participantes')} className="tab">Participantes <span className="tab-count">{selected.participantes.toLocaleString('es-PE')}</span></button>
          </div>

          {detailView === 'participantes' ? (
            <AdminParticipantes sorteoId={selected.id} onCountChange={(delta) => setSorteos((current) => current.map((item) => (item.id === selected.id ? { ...item, participantes: Math.max(0, item.participantes + delta) } : item)))} />
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
              <div className="space-y-5 lg:space-y-6">
                <button type="button" onClick={() => setDetailView('participantes')} className="card card-strong group flex w-full items-center justify-between gap-4 px-5 py-5 text-left">
                  <span>
                    <span className="block text-sm font-medium">Participantes</span>
                    <span className="mt-1 block text-[28px] font-bold leading-tight tracking-[-0.01em]">{selected.participantes.toLocaleString('es-PE')}</span>
                  </span>
                  <span className="note inline-flex items-center gap-1 text-sm font-semibold group-hover:text-white">Ver lista<Icon name="next" className="h-4 w-4" /></span>
                </button>

                <section className="card p-5">
                  <h3>Premios</h3>
                  {prizes?.rows.length ? (
                    <ol className="mt-2 divide-y" style={{ borderColor: 'var(--color-admin-border)' }}>
                      {prizes.rows.map((prize, index) => (
                        <li key={prize.id} className="flex gap-4 border-[var(--color-admin-border)] py-3">
                          {prizes.numbered && <span className="w-24 shrink-0 text-sm font-semibold" style={{ color: 'var(--color-admin-primary-text)' }}>{prizes.labels[index]}</span>}
                          <span className="min-w-0 text-sm"><span className="font-semibold">{prize.name}</span>{prize.details && <span className="note mt-0.5 block whitespace-pre-line">{prize.details}</span>}</span>
                        </li>
                      ))}
                    </ol>
                  ) : <p className="note mt-2 text-sm">Sin premios. Agrégalos desde «Editar sorteo».</p>}
                  {prizes?.note && <p className="note mt-1 border-t pt-3 text-xs" style={{ borderColor: 'var(--color-admin-border)' }}>{prizes.note}</p>}
                </section>

                {selected.descripcion && <section className="card p-5">
                  <h3>Descripción</h3>
                  <p className="mt-2 max-w-[70ch] whitespace-pre-line text-sm">{selected.descripcion}</p>
                </section>}
              </div>

              <div className="space-y-5 lg:space-y-6">
                <section className="card p-5">
                  <h3>Compartir</h3>
                  <p className="note mt-1 break-all text-xs">{publicUrl(selected.slug)}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => void copyLink(selected)} disabled={!PUBLIC_BASE_URL} className="btn btn-secondary !px-3"><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copiado' : 'Copiar enlace'}</button>
                    <button type="button" onClick={() => setQrRaffle(selected)} className="btn btn-secondary !px-3"><Icon name="qr" />Ver QR</button>
                  </div>
                </section>

                <section className="card p-5">
                  <h3><label htmlFor="estado-sorteo">Estado</label></h3>
                  <select id="estado-sorteo" value={selected.estado} onChange={(event) => void updateStatus(selected, event.target.value as AdminSorteo['estado'])} className="ed-input mt-3 min-h-11 w-full border px-3 text-sm">
                    <option value="pendiente">Borrador (nadie lo ve)</option><option value="activo">Publicado</option><option value="finalizado">Finalizado</option>
                  </select>
                  <p className="note mt-2 text-xs">El cambio se aplica al momento en la página del sorteo.</p>
                </section>

                <button type="button" onClick={() => { setDeleteConfirm(''); setDeleteTarget(selected); }} className="btn btn-danger-quiet w-full"><Icon name="trash" />Eliminar sorteo</button>
              </div>
            </div>
          )}
        </>}
      </div>
    ) : (
      /* ── Lista de sorteos ───────────────────────────────── */
      <section className="card overflow-hidden">
        <div role="tablist" aria-label="Filtrar sorteos" className="tabs border-b-0 px-2 pt-1">
          {filters.map((item) => (
            <button key={item.key} type="button" role="tab" aria-selected={filter === item.key} onClick={() => setFilter(item.key)} className="tab">{item.label} <span className="tab-count">{item.count}</span></button>
          ))}
        </div>
        {loading ? <SkeletonRows />
          : visible.length === 0 ? <Empty action={filter === 'todos' && onCreate ? <button type="button" onClick={onCreate} className="btn btn-primary"><Icon name="plus" />Crear sorteo</button> : undefined}>{filter === 'todos' ? 'Todavía no hay sorteos. Crea el primero para empezar a recibir participantes.' : 'No hay sorteos en este estado.'}</Empty>
          : (
            <table className="tbl">
              <thead><tr><th>Sorteo</th><th className="max-md:hidden">Estado</th><th className="max-md:hidden">Fechas</th><th className="num">Participantes</th><th className="w-10"><span className="sr-only">Abrir</span></th></tr></thead>
              <tbody>
                {visible.map((raffle) => {
                  const state = stateOf(raffle);
                  return (
                    <tr key={raffle.id} onClick={() => openRaffle(raffle)} className="tbl-link">
                      <td>
                        <span className="flex items-center gap-3">
                          <BrandMark imagenUrl={raffle.imagen_url} className="h-11 w-16 max-sm:hidden" />
                          <span className="min-w-0">
                            <button type="button" onClick={(event) => { event.stopPropagation(); openRaffle(raffle); }} className="text-left font-semibold">{raffle.nombre}</button>
                            <span className="note block text-xs">{brandOf(raffle.imagen_url)?.label ?? 'Sin negocio'}</span>
                            <span className="mt-1.5 block md:hidden"><StateBadge state={state} /></span>
                          </span>
                        </span>
                      </td>
                      <td className="max-md:hidden"><StateBadge state={state} /></td>
                      <td className="whitespace-nowrap max-md:hidden">{shortRange(raffle.fechaInicio, raffle.fechaFin)}<span className="note block text-xs">{timeLeft(state, raffle.fechaInicio, raffle.fechaFin)}</span></td>
                      <td className="num font-semibold">{raffle.participantes.toLocaleString('es-PE')}</td>
                      <td className="note !pl-0"><Icon name="next" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
      </section>
    )}

    {qrRaffle && <Modal title={`QR de ${qrRaffle.nombre}`} onClose={() => setQrRaffle(null)}>
      <div className="text-center">
        {qrImage ? <img src={qrImage} alt={`Código QR para ${qrRaffle.nombre}`} className="mx-auto h-64 w-64 rounded-xl border" style={{ borderColor: 'var(--color-admin-border)' }} />
          : <p className="note mx-auto flex h-64 max-w-xs items-center justify-center text-sm">{PUBLIC_BASE_URL ? 'Generando código QR…' : 'Configura VITE_PUBLIC_SITE_URL para generar el QR con tu dominio público.'}</p>}
        <p className="note mt-4 break-all text-xs">{publicUrl(qrRaffle.slug)}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <a href={qrImage || undefined} onClick={(event) => { if (!qrImage) event.preventDefault(); }} download={`qr-${qrRaffle.slug}.png`} aria-disabled={!qrImage} className="btn btn-primary"><Icon name="download" />Descargar PNG</a>
          <button type="button" onClick={() => void copyLink(qrRaffle)} disabled={!PUBLIC_BASE_URL} className="btn btn-secondary"><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copiado' : 'Copiar enlace'}</button>
        </div>
      </div>
    </Modal>}

    {deleteTarget && (() => {
      const needsTyping = deleteTarget.participantes > 0;
      const canDelete = !deleting && (!needsTyping || deleteConfirm.trim().toUpperCase() === 'ELIMINAR');
      return <Modal title="Eliminar sorteo" onClose={() => { if (!deleting) setDeleteTarget(null); }}>
        <div className="space-y-4 text-sm">
          <p>Vas a eliminar <strong>«{deleteTarget.nombre}»</strong>. Esta acción no se puede deshacer.</p>
          <ul className="notice notice-error list-disc space-y-1 !pl-8">
            <li>Se borrarán sus <strong>{deleteTarget.participantes.toLocaleString('es-PE')} participantes</strong> y sus respuestas.</li>
            <li>Se borrarán sus preguntas y su imagen de fondo.</li>
            <li>El enlace y el código QR del sorteo dejarán de funcionar.</li>
          </ul>
          {needsTyping && <label className="block font-medium">Para confirmar, escribe <strong>ELIMINAR</strong>
            <input autoFocus value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm" />
          </label>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="btn btn-secondary">Cancelar</button>
            <button type="button" onClick={() => void deleteRaffle(deleteTarget)} disabled={!canDelete} className="btn btn-danger">{deleting ? 'Eliminando…' : 'Eliminar sorteo'}</button>
          </div>
        </div>
      </Modal>;
    })()}
    {leaveDialog}
  </div>;
}
