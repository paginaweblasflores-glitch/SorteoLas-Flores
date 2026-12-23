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

type NavModule = { id: string; label: string; icon: IconName; page?: PageId; children?: Array<{ id: PageId; label: string }> };

const NAV: NavModule[] = [
  { id: 'inicio', label: 'Inicio', icon: 'home', page: 'inicio' },
  {
    id: 'mod-sorteos', label: 'Sorteos', icon: 'ticket',
    children: [
      { id: 'sorteos', label: 'Todos los sorteos' },
      { id: 'sorteo-nuevo', label: 'Crear sorteo' },
    ],
  },
  {
    id: 'mod-negocios', label: 'Negocios', icon: 'store',
    children: [
      { id: 'ubicacion', label: 'Datos de los negocios' },
      { id: 'qr', label: 'QR de Google Maps' },
      { id: 'qr-tripadvisor', label: 'QR de Tripadvisor' },
    ],
  },
  { id: 'reportes', label: 'Reportes', icon: 'chart', page: 'reportes' },
];

const moduleOf = (page: PageId) => NAV.find((item) => item.children?.some((child) => child.id === page))?.id;

export default function AdminLayout({ onExit }: { onExit: () => void }) {
  const [page, setPage] = useState<PageId>('inicio');
  const [raffle, setRaffle] = useState<{ id: string; view: RaffleView } | null>(null);
  /** Cambia en cada navegación: al volver a pulsar "Todos los sorteos" se regresa a la lista. */
  const [visit, setVisit] = useState(0);
  const [openModules, setOpenModules] = useState<string[]>(['mod-sorteos']);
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

  function show(next: PageId, openedRaffle: typeof raffle = null) {
    setSidebarOpen(false);
    guardedLeave(() => {
      setPage(next);
      setRaffle(openedRaffle);
      setVisit((count) => count + 1);
      // Al llegar desde otra pantalla, el módulo de destino queda abierto en el menú.
      const target = moduleOf(next);
      if (target) setOpenModules((current) => (current.includes(target) ? current : [...current, target]));
      main.current?.scrollTo(0, 0);
    });
  }
  const openRaffle = (id: string, view: RaffleView = 'resumen') => show('sorteos', { id, view });

  function toggleModule(id: string) {
    setOpenModules((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  return (
    <div className="admin-theme flex h-dvh overflow-hidden" style={{ background: 'var(--color-admin-bg)', color: 'var(--color-admin-text)', fontFamily: 'var(--font-body)' }}>
      {sidebarOpen && <div className="fixed inset-0 z-20 lg:hidden" style={{ background: 'rgb(31 20 23 / 0.6)' }} onClick={() => setSidebarOpen(false)} />}

      <aside className={`side fixed z-30 flex h-full w-64 shrink-0 flex-col transition-transform duration-200 lg:static lg:visible lg:w-60 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}>
        <div className="flex items-center gap-3 px-4 pb-4 pt-5">
          <img src="/marca/logo-circular.webp" alt="Restaurante Las Flores y Hotel Umaru" className="h-11 w-11 shrink-0 select-none rounded-full object-contain" draggable={false} />
          <span className="min-w-0 leading-tight">
            <span className="block text-[15px] font-bold text-white">Panel de sorteos</span>
            <span className="side-muted mt-0.5 block text-xs">Las Flores · Umaru</span>
          </span>
        </div>

        <nav aria-label="Menú principal" className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3">
          <ul className="space-y-0.5">
            {NAV.map((item) => {
              const { page: target, children } = item;
              if (!children) return (
                <li key={item.id}>
                  <button type="button" onClick={() => target && show(target)} aria-current={page === target ? 'page' : undefined} className="side-item"><Icon name={item.icon} className="h-5 w-5" />{item.label}</button>
                </li>
              );
              const open = openModules.includes(item.id);
              const panelId = `nav-${item.id}`;
              return (
                <li key={item.id}>
                  <button type="button" onClick={() => toggleModule(item.id)} aria-expanded={open} aria-controls={panelId} className={`side-item ${moduleOf(page) === item.id ? 'text-white' : ''}`}>
                    <Icon name={item.icon} className="h-5 w-5" />
                    <span className="flex-1">{item.label}</span>
                    <Icon name="next" className={`side-muted h-4 w-4 transition-transform duration-200 ${open ? 'rotate-90' : ''}`} />
                  </button>
                  <ul id={panelId} hidden={!open} className="mb-1.5 ml-[21px] mt-0.5 space-y-0.5 border-l pl-2.5" style={{ borderColor: '#4d323a' }}>
                    {children.map((child) => (
                      <li key={child.id}><button type="button" onClick={() => show(child.id)} aria-current={page === child.id ? 'page' : undefined} className="side-item !min-h-9 !py-1.5">{child.label}</button></li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t px-3 py-3" style={{ borderColor: 'var(--color-admin-sidebar-line)' }}>
          <div ref={accountRef} className="relative">
            {accountOpen && (
              <div role="menu" aria-label="Opciones de la cuenta" className="side-menu absolute bottom-full left-0 mb-2 w-52 rounded-xl border p-1.5">
                <button role="menuitem" type="button" onClick={() => { setAccountOpen(false); guardedLeave(onExit); }} className="side-item">
                  <Icon name="logout" />Cerrar sesión
                </button>
              </div>
            )}
            <button type="button" aria-haspopup="menu" aria-expanded={accountOpen} onClick={() => setAccountOpen((v) => !v)} className="side-item">
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: 'var(--color-admin-primary)' }}>
                {(adminEmail[0] ?? 'A').toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-white">Administrador</span>
                <span className="side-muted block truncate text-xs font-normal" title={adminEmail}>{adminEmail || '—'}</span>
              </span>
              <Icon name="up" className={`h-4 w-4 transition-transform ${accountOpen ? 'rotate-180' : ''}`} />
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
