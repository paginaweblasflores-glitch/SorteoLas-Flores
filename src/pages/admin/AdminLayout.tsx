import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import AdminDashboard from './Dashboard';
import AdminSorteos from './SorteosAdmin';
import AdminUbicacion from './Ubicacion';
import AdminReportes from './Reportes';
import AdminQR from './QRConfig';
import AdminTripadvisorQR from './TripadvisorQR';
import { guardedLeave, Icon, type IconName } from './ui';

type PageId = 'inicio' | 'sorteos' | 'sorteo-nuevo' | 'reportes' | 'ubicacion' | 'qr' | 'qr-tripadvisor';
export type RaffleView = 'resumen' | 'participantes';

/** Todo a un clic: los grupos solo ordenan, no se abren ni se cierran. */
const NAV: Array<{ group?: string; items: Array<{ id: PageId; label: string; icon: IconName }> }> = [
  { items: [{ id: 'inicio', label: 'Inicio', icon: 'home' }] },
  {
    group: 'Sorteos',
    items: [
      { id: 'sorteos', label: 'Todos los sorteos', icon: 'ticket' },
      { id: 'sorteo-nuevo', label: 'Crear sorteo', icon: 'plus' },
      { id: 'reportes', label: 'Reportes', icon: 'chart' },
    ],
  },
  {
    group: 'Negocios',
    items: [
      { id: 'ubicacion', label: 'Datos de los negocios', icon: 'store' },
      { id: 'qr', label: 'QR de Google Maps', icon: 'pin' },
      { id: 'qr-tripadvisor', label: 'QR de Tripadvisor', icon: 'star' },
    ],
  },
];

const COLLAPSED_KEY = 'panel-menu-plegado';

function readCollapsed() {
  try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; }
}

export default function AdminLayout({ onExit }: { onExit: () => void }) {
  const [page, setPage] = useState<PageId>('inicio');
  const [raffle, setRaffle] = useState<{ id: string; view: RaffleView } | null>(null);
  /** Cambia en cada navegación: al volver a pulsar "Todos los sorteos" se regresa a la lista. */
  const [visit, setVisit] = useState(0);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!accountOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setAccountOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen]);

  useEffect(() => {
    let cancelled = false;
    void supabase?.auth.getUser().then(({ data }) => {
      if (!cancelled) setAdminEmail(data.user?.email ?? '');
    });
    return () => { cancelled = true; };
  }, []);

  function show(next: PageId, target: typeof raffle = null) {
    setSidebarOpen(false);
    guardedLeave(() => {
      setPage(next);
      setRaffle(target);
      setVisit((count) => count + 1);
      main.current?.scrollTo(0, 0);
    });
  }
  const openRaffle = (id: string, view: RaffleView = 'resumen') => show('sorteos', { id, view });

  function toggleCollapsed() {
    setCollapsed(!collapsed);
    try { localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1'); } catch { /* sin almacenamiento: solo no se recuerda */ }
  }

  /** Oculta el texto cuando el menú está plegado (solo en computadora). */
  const textClass = collapsed ? 'lg:sr-only' : '';

  return (
    <div className="admin-theme flex h-dvh overflow-hidden" style={{ background: 'var(--color-admin-bg)', color: 'var(--color-admin-text)', fontFamily: 'var(--font-body)' }}>
      {sidebarOpen && <div className="fixed inset-0 z-20 lg:hidden" style={{ background: 'rgb(31 20 23 / 0.6)' }} onClick={() => setSidebarOpen(false)} />}

      <aside className={`side fixed z-30 flex h-full w-64 shrink-0 flex-col transition-transform duration-200 lg:static lg:visible lg:translate-x-0 ${collapsed ? 'lg:w-[68px]' : 'lg:w-60'} ${sidebarOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}>
        <div className={`flex items-center gap-3 px-4 pb-4 pt-5 ${collapsed ? 'lg:px-3' : ''}`}>
          <img src="/marca/logo-circular.webp" alt="Restaurante Las Flores y Hotel Umaru" className="h-11 w-11 shrink-0 select-none rounded-full object-contain" draggable={false} />
          <span className={`min-w-0 leading-tight ${textClass}`}>
            <span className="block text-[15px] font-bold text-white">Panel de sorteos</span>
            <span className="side-muted mt-0.5 block text-xs">Las Flores · Umaru</span>
          </span>
        </div>

        <nav aria-label="Menú principal" className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3">
          {NAV.map((section, index) => (
            <div key={section.group ?? 'inicio'} role="group" aria-label={section.group} className={index ? 'mt-5' : 'mt-1'}>
              {section.group && <p aria-hidden="true" className={`side-muted px-3 pb-1.5 text-xs font-semibold ${collapsed ? 'lg:hidden' : ''}`}>{section.group}</p>}
              <ul className="space-y-0.5">
                {section.items.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => show(item.id)} aria-current={page === item.id ? 'page' : undefined} title={collapsed ? item.label : undefined} className="side-item">
                      <Icon name={item.icon} className="h-5 w-5" />
                      <span className={`truncate ${textClass}`}>{item.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t px-3 py-3" style={{ borderColor: 'var(--color-admin-sidebar-line)' }}>
          <button type="button" onClick={toggleCollapsed} title={collapsed ? 'Mostrar menú' : undefined} className="side-item mb-1 max-lg:hidden">
            <Icon name="panel" className="h-5 w-5" />
            <span className={textClass}>{collapsed ? 'Mostrar menú' : 'Ocultar menú'}</span>
          </button>
          <div ref={accountRef} className="relative">
            {accountOpen && (
              <div role="menu" aria-label="Opciones de la cuenta" className="side-menu absolute bottom-full left-0 mb-2 w-52 rounded-xl border p-1.5">
                <button role="menuitem" type="button" onClick={() => { setAccountOpen(false); guardedLeave(onExit); }} className="side-item">
                  <Icon name="logout" />Cerrar sesión
                </button>
              </div>
            )}
            <button type="button" aria-haspopup="menu" aria-expanded={accountOpen} onClick={() => setAccountOpen((v) => !v)} className={`side-item ${collapsed ? 'lg:px-1.5' : ''}`}>
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: 'var(--color-admin-primary)' }}>
                {(adminEmail[0] ?? 'A').toUpperCase()}
              </span>
              <span className={`min-w-0 flex-1 leading-tight ${textClass}`}>
                <span className="block text-white">Administrador</span>
                <span className="side-muted block truncate text-xs font-normal" title={adminEmail}>{adminEmail || '—'}</span>
              </span>
              <Icon name="up" className={`h-4 w-4 transition-transform ${accountOpen ? 'rotate-180' : ''} ${collapsed ? 'lg:hidden' : ''}`} />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="side flex h-14 shrink-0 items-center gap-2 px-3 lg:hidden">
          <button type="button" aria-label="Abrir menú" onClick={() => setSidebarOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-lg text-white"><Icon name="menu" className="h-6 w-6" /></button>
          <span className="text-[15px] font-bold text-white">Panel de sorteos</span>
        </div>
        <main ref={main} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <div className="mx-auto max-w-[1320px]">
            {page === 'inicio' && <AdminDashboard onOpenRaffle={openRaffle} onCreate={() => show('sorteo-nuevo')} />}
            {page === 'sorteos' && <AdminSorteos key={visit} initialSelectedId={raffle?.id} initialView={raffle?.view} onCreate={() => show('sorteo-nuevo')} />}
            {page === 'sorteo-nuevo' && <AdminSorteos key={visit} mode="create" onOpenRaffle={openRaffle} />}
            {page === 'reportes' && <AdminReportes />}
            {page === 'ubicacion' && <AdminUbicacion />}
            {page === 'qr' && <AdminQR />}
            {page === 'qr-tripadvisor' && <AdminTripadvisorQR />}
          </div>
        </main>
      </div>
    </div>
  );
}
