import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getLocalParticipants } from '../../data/mockData';
import { supabase } from '../../lib/supabase';
import BirthDateField from '../customer/BirthDateField';
import { HUAMANGA_DISTRICTS } from '../customer/publicFields';
import { Empty, Icon, Modal, Notice, SkeletonRows } from './ui';

type ParticipantRow = {
  id: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  distrito?: string | null;
  provincia?: string | null;
  departamento?: string | null;
  fecha_nacimiento?: string | null;
  participacion_fecha: string;
  created_at: string;
  sorteo_id: string;
  estado: 'activo' | 'ganador' | 'descalificado';
  preguntas_snapshot?: Array<{ id: string; texto: string; respuesta: string | string[] | null }> | null;
};

const PRINT_PAGE_SIZE = 30;
const LIST_PAGE_SIZE = 50;

/** Fecha ISO (AAAA-MM-DD) → dd/mm/aaaa. */
function formatBirthday(iso?: string | null) {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
}

/** Participantes de un sorteo: búsqueda, filtro por fecha, copiar nombres y respuestas de la encuesta. */
export default function AdminParticipantes({ sorteoId, onCountChange }: { sorteoId: string; onCountChange?: (delta: number) => void }) {
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<ParticipantRow | null>(null);
  const [deleting, setDeleting] = useState<ParticipantRow | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadParticipants() {
      if (!supabase) {
        setParticipants(getLocalParticipants().filter((participant) => participant.sorteo_id === sorteoId));
        setLoadError('');
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError('');
      const pageSize = 1000;
      const allParticipants: ParticipantRow[] = [];
      let offset = 0;

      while (true) {
        const participantsResult = await supabase.from('participantes')
          .select('id, nombres, apellidos, telefono, fecha_nacimiento, departamento, provincia, distrito, participacion_fecha, created_at, sorteo_id, estado, preguntas_snapshot')
          .eq('sorteo_id', sorteoId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(offset, offset + pageSize - 1);

        if (cancelled) return;
        if (participantsResult.error) {
          setLoadError('No se pudieron cargar los participantes. Verifica tu sesión y los permisos de Supabase.');
          setParticipants([]);
          setLoading(false);
          return;
        }

        const page = participantsResult.data ?? [];
        allParticipants.push(...page);
        if (page.length < pageSize) break;
        offset += pageSize;
      }

      setParticipants(allParticipants);
      setLoading(false);
    }

    void loadParticipants();
    return () => { cancelled = true; };
  }, [reloadKey, sorteoId]);

  const filtered = participants.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch = !q || `${p.nombres} ${p.apellidos}`.toLowerCase().includes(q) || p.telefono.includes(q);
    const matchDate = !filterDate || p.participacion_fecha === filterDate;
    return matchSearch && matchDate;
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / LIST_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const firstRow = currentPage * LIST_PAGE_SIZE;
  const rows = filtered.slice(firstRow, firstRow + LIST_PAGE_SIZE);
  const filtering = Boolean(search || filterDate);
  const printableParticipants = [...participants].sort((a, b) =>
    a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  const printablePages = Array.from(
    { length: Math.ceil(printableParticipants.length / PRINT_PAGE_SIZE) },
    (_, pageIndex) => printableParticipants.slice(
      pageIndex * PRINT_PAGE_SIZE,
      (pageIndex + 1) * PRINT_PAGE_SIZE,
    ),
  );

  async function handleCopyNames() {
    const names = participants.map((participant) => `${participant.nombres} ${participant.apellidos}`).join('\n');
    setCopyError('');
    try {
      await navigator.clipboard.writeText(names);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyError('No se pudieron copiar los nombres. Verifica los permisos del navegador.');
    }
  }

  function handleRefresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  return (
    <div>
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <span className="relative min-w-52 flex-1">
            <Icon name="search" className="note pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2" />
            <input type="search" aria-label="Buscar por nombre o celular" placeholder="Buscar por nombre o celular" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className="ed-input min-h-10 w-full border pl-10 pr-3 text-sm" />
          </span>
          <input
            type="date"
            aria-label="Ver solo los registrados en esta fecha"
            title="Ver solo los registrados en esta fecha"
            max="9999-12-31"
            value={filterDate}
            onChange={(e) => {
              const nextValue = e.target.value;
              setFilterDate(nextValue && nextValue.split('-')[0].length > 4 ? '' : nextValue);
              setPage(0);
            }}
            className="ed-input min-h-10 border px-3 text-sm"
          />
          <span className="flex flex-wrap gap-2">
            <button type="button" onClick={handleRefresh} aria-busy={loading} aria-label="Actualizar la lista" title="Actualizar la lista" className="btn btn-secondary !px-2.5"><Icon name="refresh" className={`h-[18px] w-[18px] ${loading ? 'animate-spin' : ''}`} /></button>
            <button type="button" onClick={handleCopyNames} disabled={loading || participants.length === 0} title="Copia los nombres de todos los participantes" className="btn btn-secondary"><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Nombres copiados' : 'Copiar nombres'}</button>
            <button type="button" onClick={() => window.print()} disabled={loading || participants.length === 0} title="Imprime o guarda en PDF la lista completa" className="btn btn-secondary"><Icon name="print" />Imprimir o PDF</button>
          </span>
        </div>
        {copyError && <div className="px-4 pb-4 sm:px-5"><Notice tone="error">{copyError}</Notice></div>}
        {loadError ? <div className="px-4 pb-4 sm:px-5"><Notice tone="error">{loadError}</Notice></div>
          : loading && participants.length === 0 ? <SkeletonRows rows={6} />
          : filtered.length === 0 ? <Empty action={filtering ? <button type="button" onClick={() => { setSearch(''); setFilterDate(''); }} className="btn btn-secondary">Quitar filtros</button> : undefined}>{filtering ? 'Nadie coincide con la búsqueda.' : 'Todavía no hay participantes. Aparecerán aquí apenas se registren.'}</Empty>
          : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Participante</th><th className="max-sm:hidden">Celular</th><th className="max-lg:hidden">Cumpleaños</th><th className="max-xl:hidden">Región</th><th className="max-xl:hidden">Provincia</th><th className="max-md:hidden">Distrito</th><th className="max-sm:hidden">Registro</th><th className="w-24"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <p className="font-semibold">{p.nombres} {p.apellidos}</p>
                        <p className="note text-xs sm:hidden">{p.telefono} · {p.distrito || 'Sin distrito'}</p>
                        <p className="note text-xs lg:hidden">Cumpleaños: {formatBirthday(p.fecha_nacimiento)}</p>
                        {(p.preguntas_snapshot ?? []).filter((answer) => answer.respuesta && answer.respuesta.length).map((answer) => (
                          <p key={answer.id} className="note mt-0.5 text-xs">{answer.texto}: <span style={{ color: 'var(--color-admin-text)' }}>{Array.isArray(answer.respuesta) ? answer.respuesta.join(', ') : answer.respuesta}</span></p>
                        ))}
                      </td>
                      <td className="tabular-nums max-sm:hidden">{p.telefono}</td>
                      <td className="tabular-nums max-lg:hidden">{formatBirthday(p.fecha_nacimiento)}</td>
                      <td className="max-xl:hidden">{p.departamento || 'Ayacucho'}</td>
                      <td className="max-xl:hidden">{p.provincia || 'Huamanga'}</td>
                      <td className="max-md:hidden">{p.distrito || '—'}</td>
                      <td className="whitespace-nowrap tabular-nums max-sm:hidden">{formatBirthday(p.participacion_fecha)}<span className="note block text-xs">{new Date(p.created_at).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</span></td>
                      <td>
                        <div className="flex justify-end">
                          <button type="button" onClick={() => setEditing(p)} aria-label={`Editar a ${p.nombres} ${p.apellidos}`} title="Editar" className="icon-btn"><Icon name="edit" /></button>
                          <button type="button" onClick={() => setDeleting(p)} aria-label={`Eliminar a ${p.nombres} ${p.apellidos}`} title="Eliminar" className="icon-btn icon-btn-danger"><Icon name="trash" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {filtered.length > 0 && !loadError && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm sm:px-5" style={{ borderColor: 'var(--color-admin-border)' }}>
            <p className="note tabular-nums" role="status">{(firstRow + 1).toLocaleString('es-PE')} a {(firstRow + rows.length).toLocaleString('es-PE')} de {filtered.length.toLocaleString('es-PE')}</p>
            {pageCount > 1 && <div className="flex gap-2">
              <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0} className="btn btn-secondary"><Icon name="back" className="h-4 w-4" />Anterior</button>
              <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount - 1} className="btn btn-secondary">Siguiente<Icon name="next" className="h-4 w-4" /></button>
            </div>}
          </div>
        )}
      </section>

      {editing && (
        <EditParticipant
          participant={editing}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setParticipants((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
            setEditing(null);
          }}
        />
      )}
      {deleting && (
        <DeleteParticipant
          participant={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={(id) => {
            setParticipants((current) => current.filter((item) => item.id !== id));
            setDeleting(null);
            onCountChange?.(-1);
          }}
        />
      )}
      <style>{`
        .participant-print-list{display:none}
        @media print{
          @page{size:A4 portrait;margin:15mm 12mm}
          body{margin:0!important}
          body *{visibility:hidden!important}
          #root{position:absolute!important;top:0!important;left:0!important;width:0!important;height:0!important;min-height:0!important;overflow:hidden!important;transform:none!important}
          .participant-print-list,.participant-print-list *{visibility:visible!important}
          .participant-print-list{display:flex!important;position:static!important;box-sizing:border-box;width:100%;height:267mm;flex-direction:column;color:#111;font:12px Arial,sans-serif;break-after:page;page-break-after:always}
          .participant-print-page-last{break-after:auto!important;page-break-after:auto!important}
          .participant-print-header{flex:none}
          .participant-print-header h1{margin:0 0 1mm;font-size:20px;line-height:1.1}
          .participant-print-header p{margin:0 0 2mm;color:#444}
          .participant-print-columns{display:grid;flex:1;min-height:0;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(15,minmax(0,1fr));grid-auto-flow:column;column-gap:8mm;align-items:stretch}
          .participant-print-entry{display:flex;min-width:0;min-height:0;box-sizing:border-box;flex-direction:column;justify-content:center;padding:1mm 1.5mm;border:1px solid #bbb;font-size:12pt;line-height:1;break-inside:avoid;page-break-inside:avoid}
          .participant-print-last{border:2px solid #111;background:#fff2bf!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .participant-print-name{font-weight:600}
          .participant-print-phone{display:block;margin-top:2px;color:#444;font-weight:400}
          .participant-print-marker{margin-left:4px;font-size:9px;font-weight:400;text-transform:uppercase;letter-spacing:.04em}
        }
      `}</style>
      {createPortal(
        <>
          {printablePages.map((pageParticipants, pageIndex) => (
            <section
              key={pageIndex}
              className={`participant-print-list${pageIndex === printablePages.length - 1 ? ' participant-print-page-last' : ''}`}
              aria-hidden="true"
            >
              {pageIndex === 0 && (
                <header className="participant-print-header">
                  <h1>Lista de participantes</h1>
                  <p>{printableParticipants.length} participante{printableParticipants.length !== 1 ? 's' : ''}</p>
                </header>
              )}
              <div
                className="participant-print-columns"
                style={pageParticipants.length < PRINT_PAGE_SIZE
                  ? {
                    gridTemplateRows: `repeat(${Math.ceil(pageParticipants.length / 2)}, 20mm)`,
                    alignContent: 'start',
                  }
                  : undefined}
              >
                {pageParticipants.map((participant, index) => {
                  const isLast = pageIndex * PRINT_PAGE_SIZE + index === printableParticipants.length - 1;
                  return (
                    <article key={participant.id} className={`participant-print-entry${isLast ? ' participant-print-last' : ''}`}>
                      <span className="participant-print-name">{participant.nombres} {participant.apellidos}</span>
                      <span className="participant-print-phone">
                        {participant.telefono}
                        {isLast && <span className="participant-print-marker">Último de esta impresión</span>}
                      </span>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </>,
        document.body,
      )}
    </div>
  );
}

function EditParticipant({ participant, onClose, onSaved }: { participant: ParticipantRow; onClose: () => void; onSaved: (updated: ParticipantRow) => void }) {
  const [form, setForm] = useState({
    nombres: participant.nombres,
    apellidos: participant.apellidos,
    telefono: participant.telefono,
    fecha_nacimiento: participant.fecha_nacimiento ?? '',
    distrito: participant.distrito || 'Ayacucho',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (form.nombres.trim().length < 2 || form.apellidos.trim().length < 2) { setError('Escribe el nombre y el apellido.'); return; }
    if (!/^9[0-9]{8}$/.test(form.telefono)) { setError('El celular debe tener 9 dígitos y empezar con 9.'); return; }
    if (!form.fecha_nacimiento) { setError('Escribe una fecha de cumpleaños válida.'); return; }
    setSaving(true);
    setError('');
    const changes = {
      nombres: form.nombres.trim(),
      apellidos: form.apellidos.trim(),
      telefono: form.telefono,
      fecha_nacimiento: form.fecha_nacimiento,
      departamento: 'Ayacucho',
      provincia: 'Huamanga',
      distrito: form.distrito,
    };
    const { error: updateError } = await supabase.from('participantes').update(changes).eq('id', participant.id);
    setSaving(false);
    if (updateError) {
      setError(updateError.code === '23505'
        ? 'Ese celular ya tiene otra participación registrada ese mismo día.'
        : 'No se pudieron guardar los cambios. Verifica tu sesión e inténtalo de nuevo.');
      return;
    }
    onSaved({ ...participant, ...changes });
  }

  return (
    <Modal title="Editar participante" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">Nombres
            <input value={form.nombres} onChange={(event) => setForm((f) => ({ ...f, nombres: event.target.value }))} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm" />
          </label>
          <label className="block text-sm font-medium">Apellidos
            <input value={form.apellidos} onChange={(event) => setForm((f) => ({ ...f, apellidos: event.target.value }))} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm" />
          </label>
          <label className="block text-sm font-medium">Celular (9 dígitos)
            <input inputMode="numeric" maxLength={9} value={form.telefono} onChange={(event) => setForm((f) => ({ ...f, telefono: event.target.value.replace(/\D/g, '') }))} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm tabular-nums" />
          </label>
          <div className="panel-birthday"><BirthDateField value={form.fecha_nacimiento} onChange={(iso) => setForm((f) => ({ ...f, fecha_nacimiento: iso }))} /></div>
          <label className="block text-sm font-medium">Distrito
            <select value={form.distrito} onChange={(event) => setForm((f) => ({ ...f, distrito: event.target.value }))} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm">
              {HUAMANGA_DISTRICTS.map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
          </label>
        </div>
        <p className="note text-xs">Región: Ayacucho · Provincia: Huamanga</p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">Cancelar</button>
          <button type="submit" disabled={saving} className="btn btn-primary">{saving ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteParticipant({ participant, onClose, onDeleted }: { participant: ParticipantRow; onClose: () => void; onDeleted: (id: string) => void }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    if (!supabase) return;
    setDeleting(true);
    setError('');
    const { data, error: deleteError } = await supabase.from('participantes').delete().eq('id', participant.id).select('id');
    setDeleting(false);
    if (deleteError || !data?.length) {
      setError(deleteError
        ? 'No se pudo eliminar. Verifica tu sesión e inténtalo de nuevo.'
        : 'No se pudo eliminar: falta el permiso en Supabase (ejecuta supabase/participantes_eliminar.sql).');
      return;
    }
    onDeleted(participant.id);
  }

  return (
    <Modal title="Eliminar participante" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p>Vas a eliminar a <strong>{participant.nombres} {participant.apellidos}</strong> ({participant.telefono}). Se borrará su participación y sus respuestas. Esta acción no se puede deshacer.</p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={deleting} className="btn btn-secondary">Cancelar</button>
          <button type="button" onClick={() => void remove()} disabled={deleting} className="btn btn-danger">{deleting ? 'Eliminando…' : 'Eliminar participante'}</button>
        </div>
      </div>
    </Modal>
  );
}
