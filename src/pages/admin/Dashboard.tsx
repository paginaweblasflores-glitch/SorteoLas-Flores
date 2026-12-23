import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { RaffleView } from './AdminLayout';
import { BrandMark, brandColor, dateKey, DayChart, Empty, Icon, Metric, Notice, PageHeader, raffleState, shortRange, SkeletonRows, StateBadge, timeLeft, type ActivityDay } from './ui';

type DashboardRaffle = {
  id: string;
  nombre: string;
  imagen_url: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  estado: 'activo' | 'pendiente' | 'finalizado';
  participantes: Array<{ count: number }>;
};

type RecentParticipant = {
  id: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  distrito?: string | null;
  created_at: string;
  sorteo_id: string;
  estado: 'activo' | 'ganador' | 'descalificado';
};

type DashboardData = {
  raffles: DashboardRaffle[];
  recentParticipants: RecentParticipant[];
  /** Participaciones por día de la última semana, separadas por sorteo. */
  activityByRaffle: Record<string, ActivityDay[]>;
  totalParticipants: number;
};

const PAGE_SIZE = 1000;

/** Registros desde una fecha, por páginas: Supabase entrega como máximo 1000 filas por consulta. */
async function fetchActivity(since: string) {
  const rows: Array<{ created_at: string; sorteo_id: string }> = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase!.from('participantes').select('created_at,sorteo_id').gte('created_at', since)
      .order('created_at', { ascending: true }).order('id', { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
    if (error) return { rows, error };
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE_SIZE) return { rows, error: null };
  }
}

/** "Hoy se registraron 23 personas, 5 más que ayer." */
function headline(today: number, yesterday: number) {
  const people = today === 0 ? 'Hoy todavía no hay registros' : today === 1 ? 'Hoy se registró 1 persona' : `Hoy se registraron ${today.toLocaleString('es-PE')} personas`;
  if (today === 0) return yesterday ? `${people}. Ayer hubo ${yesterday.toLocaleString('es-PE')}.` : `${people}.`;
  if (today === yesterday) return `${people}, igual que ayer.`;
  return `${people}, ${Math.abs(today - yesterday).toLocaleString('es-PE')} ${today > yesterday ? 'más' : 'menos'} que en todo el día de ayer.`;
}

export default function AdminDashboard({ onOpenRaffle, onCreate }: { onOpenRaffle: (id: string, view?: RaffleView) => void; onCreate: () => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!supabase) {
      setError('Conecta Supabase para consultar la información real del panel.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const now = new Date();
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).toISOString();

    const [rafflesResult, participantCountResult, recentResult, activityResult] = await Promise.all([
      supabase.from('sorteos')
        .select('id,nombre,imagen_url,fecha_inicio,fecha_fin,estado,participantes(count)')
        .order('created_at', { ascending: false }),
      supabase.from('participantes').select('id', { count: 'exact', head: true }),
      supabase.from('participantes')
        .select('id,nombres,apellidos,telefono,distrito,created_at,sorteo_id,estado')
        .order('created_at', { ascending: false }).limit(8),
      fetchActivity(weekStart),
    ]);

    setLoading(false);
    if ([rafflesResult, participantCountResult, recentResult, activityResult].some((result) => result.error)) {
      setError('No se pudieron cargar los datos. Revisa tu conexión y pulsa «Actualizar»; si continúa, vuelve a iniciar sesión.');
      return;
    }

    const raffles = (rafflesResult.data ?? []) as DashboardRaffle[];
    const counts = new Map<string, number>();
    for (const participant of activityResult.rows) {
      const key = `${participant.sorteo_id}|${dateKey(new Date(participant.created_at))}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const weekDays = Array.from({ length: 7 }, (_, index) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index)));

    setData({
      raffles,
      recentParticipants: (recentResult.data ?? []) as RecentParticipant[],
      activityByRaffle: Object.fromEntries(raffles.map((raffle) => [
        raffle.id,
        weekDays.map((date) => ({ date, count: counts.get(`${raffle.id}|${date}`) ?? 0 })),
      ])),
      totalParticipants: participantCountResult.count ?? 0,
    });
  }, []);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  const raffles = (data?.raffles ?? []).map((raffle) => ({
    ...raffle,
    state: raffleState(raffle.estado, raffle.fecha_inicio, raffle.fecha_fin),
    total: raffle.participantes?.[0]?.count ?? 0,
    days: data?.activityByRaffle[raffle.id] ?? [],
  }));
  const names = new Map(raffles.map((raffle) => [raffle.id, raffle.nombre]));
  const dayTotal = (index: number) => raffles.reduce((sum, raffle) => sum + (raffle.days[index]?.count ?? 0), 0);
  const today = dayTotal(6);
  const week = Array.from({ length: 7 }, (_, index) => dayTotal(index)).reduce((sum, count) => sum + count, 0);
  const published = raffles.filter((raffle) => raffle.state === 'publicado').length;
  // Un gráfico por sorteo: los publicados y los que tuvieron registros esta semana, del más antiguo al más nuevo.
  const chartRaffles = raffles
    .filter((raffle) => raffle.state === 'publicado' || raffle.days.some((day) => day.count > 0))
    .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));

  return (
    <div className="space-y-6">
      <PageHeader title="Inicio" actions={<>
        <button type="button" onClick={() => void loadDashboard()} disabled={loading} className="btn btn-secondary"><Icon name="refresh" />{loading ? 'Actualizando…' : 'Actualizar'}</button>
        <button type="button" onClick={onCreate} className="btn btn-primary"><Icon name="plus" />Crear sorteo</button>
      </>}>
        <span className="inline-block first-letter:uppercase">{new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
      </PageHeader>

      {error && <Notice tone="error">{error}</Notice>}
      {data && <p className="text-lg font-semibold leading-snug">{headline(today, dayTotal(5))}</p>}

      <section aria-label="Cifras principales" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Metric strong label="Participantes" value={data?.totalParticipants} detail="En todos los sorteos" />
        <Metric label="Hoy" value={data ? today : undefined} detail="Desde la medianoche" />
        <Metric label="Últimos 7 días" value={data ? week : undefined} detail="Incluye hoy" />
        <Metric label="Sorteos publicados" value={data ? published : undefined} detail={data ? `De ${raffles.length} en total` : undefined} />
      </section>

      <section className="card overflow-hidden">
        <div className="card-head"><h2>Sorteos</h2></div>
        {!data ? (loading ? <SkeletonRows rows={3} /> : <Empty>No hay datos para mostrar.</Empty>)
          : raffles.length === 0 ? <Empty action={<button type="button" onClick={onCreate} className="btn btn-primary"><Icon name="plus" />Crear sorteo</button>}>Todavía no hay sorteos. Crea el primero para empezar a recibir participantes.</Empty>
          : (
            <table className="tbl">
              <thead><tr>
                <th>Sorteo</th><th className="max-md:hidden">Estado</th><th className="max-md:hidden">Fechas</th><th className="num max-sm:hidden">Hoy</th><th className="num">Participantes</th><th className="w-10"><span className="sr-only">Abrir</span></th>
              </tr></thead>
              <tbody>
                {raffles.map((raffle) => (
                  <tr key={raffle.id} onClick={() => onOpenRaffle(raffle.id)} className="tbl-link">
                    <td>
                      <span className="flex items-center gap-3">
                        <BrandMark imagenUrl={raffle.imagen_url} className="h-10 w-14 max-sm:hidden" />
                        <span className="min-w-0">
                          <button type="button" onClick={(event) => { event.stopPropagation(); onOpenRaffle(raffle.id); }} className="text-left font-semibold">{raffle.nombre}</button>
                          <span className="mt-1 block md:hidden"><StateBadge state={raffle.state} /></span>
                        </span>
                      </span>
                    </td>
                    <td className="max-md:hidden"><StateBadge state={raffle.state} /></td>
                    <td className="whitespace-nowrap max-md:hidden">{shortRange(raffle.fecha_inicio, raffle.fecha_fin)}<span className="note block text-xs">{timeLeft(raffle.state, raffle.fecha_inicio, raffle.fecha_fin)}</span></td>
                    <td className="num max-sm:hidden">{raffle.days[6]?.count ? raffle.days[6].count.toLocaleString('es-PE') : '—'}</td>
                    <td className="num"><button type="button" onClick={(event) => { event.stopPropagation(); onOpenRaffle(raffle.id, 'participantes'); }} aria-label={`Ver los ${raffle.total} participantes de ${raffle.nombre}`} title="Ver participantes" className="link font-semibold">{raffle.total.toLocaleString('es-PE')}</button></td>
                    <td className="note !pl-0"><Icon name="next" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      {chartRaffles.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          {chartRaffles.map((raffle) => {
            const total = raffle.days.reduce((sum, day) => sum + day.count, 0);
            return (
              <section key={raffle.id} className="card p-5">
                <h2 className="text-base font-bold leading-snug">{raffle.nombre}</h2>
                <p className="note mb-5 mt-0.5 text-sm">{total.toLocaleString('es-PE')} {total === 1 ? 'participante' : 'participantes'} en los últimos 7 días</p>
                <DayChart days={raffle.days} color={brandColor(raffle.imagen_url)} label={`Participantes por día de ${raffle.nombre}`} />
              </section>
            );
          })}
        </div>
      )}

      <section className="card overflow-hidden">
        <div className="card-head"><h2>Últimos registros</h2></div>
        {!data ? (loading ? <SkeletonRows /> : <Empty>No hay datos para mostrar.</Empty>)
          : data.recentParticipants.length === 0 ? <Empty>Aquí aparecerán las personas que se registren en los sorteos.</Empty>
          : (
            <table className="tbl">
              <thead><tr><th>Participante</th><th className="max-md:hidden">Celular</th><th className="max-sm:hidden">Sorteo</th><th className="num">Registro</th></tr></thead>
              <tbody>
                {data.recentParticipants.map((participant) => (
                  <tr key={participant.id}>
                    <td>
                      <span className="font-semibold">{participant.nombres} {participant.apellidos}</span>
                      {participant.estado !== 'activo' && <span className={`badge ml-2 ${participant.estado === 'ganador' ? 'badge-borrador' : 'badge-finalizado'}`}>{participant.estado === 'ganador' ? 'Ganador' : 'Descalificado'}</span>}
                      <span className="note block text-xs">{participant.distrito || 'Sin distrito'}</span>
                      <span className="note block text-xs sm:hidden">{names.get(participant.sorteo_id)}</span>
                    </td>
                    <td className="tabular-nums max-md:hidden">{participant.telefono}</td>
                    <td className="max-sm:hidden">{names.get(participant.sorteo_id) ?? 'Sorteo'}</td>
                    <td className="num whitespace-nowrap">{relativeDay(participant.created_at)}<span className="note block text-xs">{new Date(participant.created_at).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
    </div>
  );
}

function relativeDay(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  if (dateKey(date) === dateKey(now)) return 'Hoy';
  if (dateKey(date) === dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Ayer';
  return date.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' }).replace('.', '');
}
