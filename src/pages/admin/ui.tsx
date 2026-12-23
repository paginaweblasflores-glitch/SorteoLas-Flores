import { useEffect } from 'react';
import { brandOf } from '../../assets/raffleLogos';

/** Piezas comunes del panel. Los estilos (`btn`, `card`, `tbl`…) están en src/index.css. */

const ICONS = {
  home: <><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10v9h12v-9" /><path d="M10 19v-5h4v5" /></>,
  ticket: <><path d="M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z" /><path d="M14 7v10" strokeDasharray="2 2.2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  chart: <><path d="M5 19V10" /><path d="M12 19V5" /><path d="M19 19v-6" /></>,
  store: <><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5.5 12v8h13v-8" /><path d="M10 20v-4.5h4V20" /></>,
  pin: <><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></>,
  star: <path d="m12 4 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8L12 4Z" />,
  users: <><circle cx="9" cy="8.5" r="3.5" /><path d="M3 19.5a6 6 0 0 1 12 0" /><path d="M16 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.2a6 6 0 0 1 3.5 5.3" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  panel: <><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M9.5 5v14" /></>,
  back: <path d="m15 6-6 6 6 6" />,
  next: <path d="m9 6 6 6-6 6" />,
  up: <path d="m6 15 6-6 6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
  refresh: <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9" /><path d="M19.5 4.5V9H15" /></>,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></>,
  qr: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2.5v2.5M20 14v6h-6M20 20h-.01" /></>,
  external: <><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
  download: <><path d="M12 4v11" /><path d="m7.5 11 4.5 4.5 4.5-4.5" /><path d="M5 20h14" /></>,
  print: <><path d="M7 9V4h10v5" /><path d="M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2" /><path d="M7 14h10v6H7z" /></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></>,
  trash: <><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5" /><path d="M5 12h11" /></>,
  target: <><circle cx="12" cy="12" r="3.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>,
};
export type IconName = keyof typeof ICONS;

export function Icon({ name, className = 'h-[18px] w-[18px]' }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>;
}

/** Título de la pantalla, una línea de contexto y las acciones a la derecha. */
export function PageHeader({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[26px] font-bold leading-tight">{title}</h1>
        {children && <p className="note mt-1 max-w-2xl text-sm">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** Indicador: qué es, la cifra y su contexto. `strong` marca la cifra principal (solo una por pantalla). */
export function Metric({ label, value, detail, strong = false }: { label: string; value: number | undefined; detail?: string; strong?: boolean }) {
  return (
    <article className={strong ? 'card card-strong px-5 py-4' : 'card px-5 py-4'}>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.01em]">{value === undefined ? <span className="skeleton inline-block h-7 w-16 align-middle" /> : value.toLocaleString('es-PE')}</p>
      {detail && <p className="note mt-1 text-xs">{detail}</p>}
    </article>
  );
}

export function Notice({ tone, children }: { tone: 'ok' | 'error' | 'info'; children: React.ReactNode }) {
  return <p role={tone === 'error' ? 'alert' : 'status'} className={`notice notice-${tone}`}>{children}</p>;
}

export function Empty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return <div className="flex flex-col items-center gap-4 px-5 py-12 text-center text-sm"><p className="note max-w-sm">{children}</p>{action}</div>;
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return <div role="status" aria-label="Cargando" className="space-y-4 p-5">{Array.from({ length: rows }, (_, index) => <div key={index} className="flex gap-6"><span className="skeleton h-5 flex-1" /><span className="skeleton h-5 w-24" /><span className="skeleton hidden h-5 w-32 sm:block" /></div>)}</div>;
}

/* ── Sorteos ─────────────────────────────────────────── */

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export type RaffleState = 'publicado' | 'programado' | 'borrador' | 'finalizado';

/** Estado real de un sorteo: toma en cuenta lo elegido en el panel y sus fechas. */
export function raffleState(estado: 'activo' | 'pendiente' | 'finalizado', start: string, end: string): RaffleState {
  if (estado === 'pendiente') return 'borrador';
  const today = dateKey(new Date());
  if (estado === 'finalizado' || today > end) return 'finalizado';
  return today < start ? 'programado' : 'publicado';
}

const STATE_LABEL: Record<RaffleState, string> = { publicado: 'Publicado', programado: 'Programado', borrador: 'Borrador', finalizado: 'Finalizado' };

export function StateBadge({ state }: { state: RaffleState }) {
  return <span className={`badge badge-${state}`}><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{STATE_LABEL[state]}</span>;
}

/** Logo del negocio en un recuadro de tamaño fijo. */
export function BrandMark({ imagenUrl, className = 'h-10 w-14' }: { imagenUrl: string | null | undefined; className?: string }) {
  const brand = brandOf(imagenUrl);
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-lg border bg-white p-1 ${className}`} style={{ borderColor: 'var(--color-admin-border)' }}>
      {brand ? <img src={brand.logo} alt={brand.label} className="max-h-full max-w-full object-contain" /> : <Icon name="ticket" />}
    </span>
  );
}

/** Color que identifica a cada negocio en los gráficos de todo el panel. */
export function brandColor(imagenUrl: string | null | undefined) {
  return brandOf(imagenUrl)?.id === 'umaru' ? 'var(--color-admin-umaru)' : 'var(--color-admin-flores)';
}

const DAY_MONTH = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' });
const shortDay = (iso: string) => DAY_MONTH.format(new Date(`${iso}T12:00:00`)).replace('.', '');

/** "1 oct – 22 dic" a partir de dos fechas ISO. */
export function shortRange(start: string, end: string) {
  return `${start ? shortDay(start) : '—'} – ${end ? shortDay(end) : '—'}`;
}

/** Lo que falta: "Cierra en 9 días", "Empieza en 2 días", "Cierra hoy". */
export function timeLeft(state: RaffleState, start: string, end: string) {
  const days = (iso: string) => Math.round((Date.parse(iso) - Date.parse(dateKey(new Date()))) / 86_400_000);
  const inDays = (count: number) => (count === 1 ? 'mañana' : `en ${count} días`);
  if (state === 'publicado') return days(end) === 0 ? 'Cierra hoy' : `Cierra ${inDays(days(end))}`;
  if (state === 'programado') return `Empieza ${inDays(days(start))}`;
  return '';
}

export type ActivityDay = { date: string; count: number };

/** Columnas por día. La de hoy va en color pleno; las demás, más suaves. */
export function DayChart({ days, color, label }: { days: ActivityDay[]; color: string; label: string }) {
  const max = Math.max(...days.map((day) => day.count), 1);
  const today = dateKey(new Date());
  const many = days.length > 7;
  return (
    <div role="img" aria-label={`${label}: ${days.map((day) => `${shortDay(day.date)}, ${day.count}`).join('; ')}`} className={`flex items-end ${many ? 'gap-1 sm:gap-2' : 'gap-2 sm:gap-3'}`}>
      {days.map((day, index) => {
        const isToday = day.date === today;
        const date = new Date(`${day.date}T12:00:00`);
        // Con muchos días, en el celular se rotula uno de cada dos (siempre el último).
        const hidden = many && (days.length - 1 - index) % 2 === 1 ? 'max-sm:invisible' : '';
        return (
          <div key={day.date} title={`${shortDay(day.date)}: ${day.count}`} className="flex min-w-0 flex-1 flex-col items-center text-xs">
            <span className={`tabular-nums ${isToday ? 'font-bold' : 'note'}`}>{day.count}</span>
            <span className="mt-1 flex h-24 w-full items-end border-b" style={{ borderColor: 'var(--color-admin-border)' }}>
              <span className="mx-auto w-full max-w-10 rounded-t" style={{ height: day.count ? `${Math.max((day.count / max) * 100, 4)}%` : 0, background: isToday ? color : `color-mix(in srgb, ${color} 42%, white)` }} />
            </span>
            <span className={`mt-1.5 whitespace-nowrap ${isToday ? 'font-bold' : 'note'} ${hidden}`}>{isToday ? 'Hoy' : many ? date.getDate() : date.toLocaleDateString('es-PE', { weekday: 'short' }).replace('.', '')}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ── Guardado y ventanas ─────────────────────────────── */

export type SaveStatus = { tone: 'ok' | 'error'; text: string } | null;

/** Botones "Guardar / Descartar" dentro de la tarjeta; solo aparecen si hay cambios. */
export function CardSave({ dirty, saving, disabled = false, status, label, onSave, onDiscard }: { dirty: boolean; saving: boolean; disabled?: boolean; status: SaveStatus; label: string; onSave: () => void; onDiscard: () => void }) {
  if (!dirty && !status) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {dirty && <>
        <button type="button" onClick={onSave} disabled={saving || disabled} className="btn btn-primary">{saving ? 'Guardando…' : label}</button>
        <button type="button" onClick={onDiscard} disabled={saving} className="btn btn-secondary">Descartar</button>
      </>}
      {status && <p role={status.tone === 'error' ? 'alert' : 'status'} className="text-sm font-medium" style={{ color: status.tone === 'error' ? 'var(--color-admin-danger)' : 'var(--color-admin-success)' }}>{status.text}</p>}
    </div>
  );
}

export function Modal({ title, onClose, size = 'max-w-lg', children }: { title: string; onClose: () => void; size?: string; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="presentation" onClick={onClose} className="fixed inset-0 z-[80] flex items-center justify-center p-4" style={{ background: 'rgb(31 20 23 / 0.6)' }}>
      <section role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()} className={`card modal max-h-[90vh] w-full overflow-y-auto p-6 ${size}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold leading-snug">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="icon-btn -mr-2 -mt-1.5"><Icon name="close" className="h-5 w-5" /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

/* ── Salir con cambios sin guardar ───────────────────── */

type Guard = (next: () => void) => void;
let leaveGuard: Guard | null = null;

/** Una pantalla con cambios pendientes registra aquí cómo preguntar antes de salir. */
export function setLeaveGuard(guard: Guard | null) { leaveGuard = guard; }
export function guardedLeave(next: () => void) { if (leaveGuard) leaveGuard(next); else next(); }
