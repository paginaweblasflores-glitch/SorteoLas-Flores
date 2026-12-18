import { useEffect, useRef } from 'react';

/** Piezas visuales compartidas por el editor de sorteos. */

export const INPUT = 'ed-input w-full rounded-lg border px-3.5 py-2.5 text-[15px]';

export function Field({ label, hint, error, optional = false, children }: {
  label: string; hint?: string; error?: string; optional?: boolean; children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold" style={{ color: 'var(--color-admin-text)' }}>
        {label}{optional && <span className="font-normal" style={{ color: 'var(--color-admin-muted)' }}> (opcional)</span>}
      </span>
      {hint && <span className="mt-0.5 block text-[13px]" style={{ color: 'var(--color-admin-muted)' }}>{hint}</span>}
      <span className="mt-2 block">{children}</span>
      {error && <FieldError>{error}</FieldError>}
    </label>
  );
}

export function FieldError({ children }: { children: React.ReactNode }) {
  return <span role="alert" className="mt-1.5 block text-[13px] font-medium" style={{ color: 'var(--color-admin-danger)' }}>{children}</span>;
}

/** Tarjeta para elegir una sola opción (negocio, plantilla, estado, tipo de pregunta…). */
export function ChoiceCard({ active, title, text, media, onSelect }: {
  active: boolean; title: string; text?: string; media?: React.ReactNode; onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className="flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors"
      style={{
        borderColor: active ? 'var(--color-admin-primary)' : 'var(--color-admin-border)',
        background: active ? 'var(--color-admin-primary-bg)' : 'var(--color-admin-card)',
        color: 'var(--color-admin-text)',
      }}
    >
      {media}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        {text && <span className="mt-0.5 block text-[13px] leading-snug" style={{ color: 'var(--color-admin-muted)' }}>{text}</span>}
      </span>
      <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2" style={{ borderColor: active ? 'var(--color-admin-primary)' : 'var(--color-admin-chart-muted)' }}>
        {active && <span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--color-admin-primary)' }} />}
      </span>
    </button>
  );
}

export function ChoiceGroup({ label, hint, error, columns = 'sm:grid-cols-2', children }: {
  label: string; hint?: string; error?: string; columns?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-sm font-semibold" style={{ color: 'var(--color-admin-text)' }}>{label}</p>
      {hint && <p className="mt-0.5 text-[13px]" style={{ color: 'var(--color-admin-muted)' }}>{hint}</p>}
      <div role="radiogroup" aria-label={label} className={`mt-2.5 grid gap-3 ${columns}`}>{children}</div>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

export function Switch({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-10 items-center gap-3 text-left text-sm" style={{ color: 'var(--color-admin-text)' }}>
      <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full transition-colors" style={{ background: checked ? 'var(--color-admin-primary)' : 'var(--color-admin-chart-muted)' }}>
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform" style={{ transform: checked ? 'translateX(20px)' : 'none' }} />
      </span>
      {label}
    </button>
  );
}

export function AddButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="ed-add inline-flex min-h-11 items-center gap-2 rounded-lg border border-dashed px-4 text-sm font-semibold">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      {children}
    </button>
  );
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="ed-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
    </button>
  );
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Asa para ordenar una lista: se arrastra con el mouse o el dedo, o se mueve con las flechas ↑ ↓.
 * Cada fila debe llevar `data-sort={group}` y `data-index={index}`.
 */
export function DragHandle({ group, index, count, label, onMove }: {
  group: string; index: number; count: number; label: string; onMove: (from: number, to: number) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const move = useRef(onMove);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => { move.current = onMove; });
  useEffect(() => () => stop.current?.(), []);

  function start(event: React.PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    let current = index;
    const row = button.current?.closest<HTMLElement>(`[data-sort="${group}"]`);
    row?.classList.add('ed-dragging');
    const onPointerMove = (moveEvent: PointerEvent) => {
      const target = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY)?.closest<HTMLElement>(`[data-sort="${group}"]`);
      if (!target) return;
      const to = Number(target.dataset.index);
      if (to === current) return;
      // Cambia solo al pasar la mitad de la otra fila: evita saltos entre filas de distinta altura.
      const box = target.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      if (to > current ? moveEvent.clientY < middle : moveEvent.clientY > middle) return;
      move.current(current, to);
      current = to;
    };
    const end = () => {
      row?.classList.remove('ed-dragging');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      stop.current = null;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    stop.current = end;
  }

  return (
    <button
      ref={button}
      type="button"
      aria-label={`Mover ${label}. Usa las flechas arriba y abajo`}
      title="Arrastra para ordenar"
      onPointerDown={start}
      onKeyDown={(event) => {
        const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : -1;
        if (to < 0 || to >= count) return;
        event.preventDefault();
        onMove(index, to);
        requestAnimationFrame(() => button.current?.focus());
      }}
      className="ed-icon ed-handle flex h-10 w-7 shrink-0 items-center justify-center rounded-lg"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
    </button>
  );
}
