import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { brandColor, DayChart, dateKey, Empty, Icon, Metric, Notice, PageHeader, raffleState, SkeletonRows, type ActivityDay } from './ui';

type ReportRaffle = {
  id: string;
  nombre: string;
  imagen_url: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  estado: 'activo' | 'pendiente' | 'finalizado';
  participantes: Array<{ count: number }>;
};

type ReportParticipant = {
  id: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  fecha_nacimiento: string;
  departamento: string;
  provincia: string;
  distrito: string;
  participacion_fecha: string;
  created_at: string;
  sorteo_id: string;
  estado: 'activo' | 'ganador' | 'descalificado';
};

type ReportData = {
  raffles: ReportRaffle[];
  totalParticipants: number;
  totalWinners: number;
  notifiedWinners: number;
  dailyStats: ActivityDay[];
};

const PAGE_SIZE = 1000;

function csvCell(value: string | null | undefined) {
  const text = value ?? '';
  const safeText = /^[\t\r=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export default function AdminReportes() {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadReports() {
      if (!supabase) {
        setError('Conecta Supabase para consultar los reportes.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const [rafflesResult, participantsResult, winnersResult, notifiedWinnersResult] = await Promise.all([
          supabase.from('sorteos')
            .select('id,nombre,imagen_url,fecha_inicio,fecha_fin,estado,participantes(count)')
            .order('created_at', { ascending: false }),
          supabase.from('participantes').select('id', { count: 'exact', head: true }),
          supabase.from('ganadores').select('id', { count: 'exact', head: true }),
          supabase.from('ganadores').select('id', { count: 'exact', head: true }).eq('notificado', true),
        ]);

        if (rafflesResult.error) throw new Error(rafflesResult.error.message);
        if (participantsResult.error) throw new Error(participantsResult.error.message);
        if (winnersResult.error) throw new Error(winnersResult.error.message);
        if (notifiedWinnersResult.error) throw new Error(notifiedWinnersResult.error.message);

        const now = new Date();
        const firstDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13);
        const firstDayKey = dateKey(firstDay);
        const participantDates: string[] = [];
        let offset = 0;

        while (true) {
          const activityResult = await supabase.from('participantes')
            .select('id,participacion_fecha')
            .gte('participacion_fecha', firstDayKey)
            .order('participacion_fecha', { ascending: true })
            .order('id', { ascending: true })
            .range(offset, offset + PAGE_SIZE - 1);

          if (activityResult.error) throw new Error(activityResult.error.message);
          const page = activityResult.data ?? [];
          participantDates.push(...page.map((participant) => participant.participacion_fecha));
          if (page.length < PAGE_SIZE) break;
          offset += PAGE_SIZE;
        }

        if (cancelled) return;

        const dailyCounts = new Map<string, number>();
        for (const date of participantDates) {
          dailyCounts.set(date, (dailyCounts.get(date) ?? 0) + 1);
        }
        const dailyStats = Array.from({ length: 14 }, (_, index) => {
          const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13 + index);
          const key = dateKey(day);
          return {
            date: key,
            count: dailyCounts.get(key) ?? 0,
          };
        });

        setData({
          raffles: (rafflesResult.data ?? []) as ReportRaffle[],
          totalParticipants: participantsResult.count ?? 0,
          totalWinners: winnersResult.count ?? 0,
          notifiedWinners: notifiedWinnersResult.count ?? 0,
          dailyStats,
        });
      } catch (loadError) {
        if (!cancelled) {
          const detail = loadError instanceof Error ? ` ${loadError.message}` : '';
          setError(`No se pudieron cargar los reportes. Verifica los permisos de Supabase.${detail}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadReports();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const published = data?.raffles.filter((raffle) => raffleState(raffle.estado, raffle.fecha_inicio, raffle.fecha_fin) === 'publicado').length;
  const byRaffle = (data?.raffles ?? [])
    .map((raffle) => ({ ...raffle, total: raffle.participantes?.[0]?.count ?? 0 }))
    .sort((a, b) => b.total - a.total);
  const maxParticipants = Math.max(...byRaffle.map((raffle) => raffle.total), 1);
  const recent = (data?.dailyStats ?? []).reduce((sum, day) => sum + day.count, 0);

  async function exportCSV() {
    if (!supabase) {
      setError('Conecta Supabase para exportar los participantes.');
      return;
    }

    setExporting(true);
    setError('');
    try {
      const raffleNames = new Map((data?.raffles ?? []).map((raffle) => [raffle.id, raffle.nombre]));
      const participants: ReportParticipant[] = [];
      let offset = 0;

      while (true) {
        const result = await supabase.from('participantes')
          .select('id,nombres,apellidos,telefono,fecha_nacimiento,departamento,provincia,distrito,participacion_fecha,created_at,sorteo_id,estado')
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(offset, offset + PAGE_SIZE - 1);

        if (result.error) throw new Error(result.error.message);
        const page = (result.data ?? []) as ReportParticipant[];
        participants.push(...page);
        if (page.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      const header = [
        'Nombres', 'Apellidos', 'Celular', 'Fecha de nacimiento', 'Departamento',
        'Provincia', 'Distrito', 'Fecha de participación', 'Fecha y hora de registro', 'Sorteo', 'Estado',
      ];
      const rows = participants.map((participant) => [
        participant.nombres,
        participant.apellidos,
        participant.telefono,
        participant.fecha_nacimiento,
        participant.departamento,
        participant.provincia,
        participant.distrito,
        participant.participacion_fecha,
        new Date(participant.created_at).toLocaleString('es-PE'),
        raffleNames.get(participant.sorteo_id) ?? 'Sorteo',
        participant.estado,
      ]);
      const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `participantes_${dateKey(new Date())}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exportError) {
      const detail = exportError instanceof Error ? ` ${exportError.message}` : '';
      setError(`No se pudo exportar la lista de participantes.${detail}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Reportes" actions={<>
        <button type="button" onClick={() => setReloadKey((key) => key + 1)} disabled={loading} className="btn btn-secondary"><Icon name="refresh" />{loading ? 'Actualizando…' : 'Actualizar'}</button>
        <button type="button" onClick={() => void exportCSV()} disabled={exporting || loading || !data?.totalParticipants} title="Descarga la lista completa para abrirla en Excel" className="btn btn-primary"><Icon name="download" />{exporting ? 'Descargando…' : 'Descargar participantes'}</button>
      </>} />

      {error && <Notice tone="error">{error}</Notice>}

      <section aria-label="Cifras principales" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Metric strong label="Participantes" value={data?.totalParticipants} detail="En todos los sorteos" />
        <Metric label="Sorteos publicados" value={published} detail={data ? `De ${data.raffles.length} en total` : undefined} />
        <Metric label="Ganadores" value={data?.totalWinners} detail="Registrados" />
        <Metric label="Ganadores avisados" value={data?.notifiedWinners} detail={data ? `De ${data.totalWinners}` : undefined} />
      </section>

      <section className="card p-5">
        <h2 className="text-base font-bold">Participantes por día</h2>
        <p className="note mb-5 mt-0.5 text-sm">{data ? `${recent.toLocaleString('es-PE')} en los últimos 14 días, sumando todos los sorteos` : 'Últimos 14 días, sumando todos los sorteos'}</p>
        {data ? <DayChart days={data.dailyStats} color="var(--color-admin-strong)" label="Participantes por día" /> : loading ? <div className="skeleton h-36" /> : <Empty>No hay datos para mostrar.</Empty>}
      </section>

      <section className="card overflow-hidden">
        <div className="card-head"><h2>Participantes por sorteo</h2></div>
        {!data ? (loading ? <SkeletonRows rows={3} /> : <Empty>No hay datos para mostrar.</Empty>)
          : byRaffle.length === 0 ? <Empty>Todavía no hay sorteos.</Empty>
          : (
            <table className="tbl">
              <thead><tr><th>Sorteo</th><th className="w-1/2 max-sm:hidden"><span className="sr-only">Comparación</span></th><th className="num">Participantes</th><th className="num max-sm:hidden">Del total</th></tr></thead>
              <tbody>
                {byRaffle.map((raffle) => (
                  <tr key={raffle.id}>
                    <td className="font-semibold">{raffle.nombre}</td>
                    <td className="max-sm:hidden"><span aria-hidden="true" className="block h-3 rounded" style={{ width: `${(raffle.total / maxParticipants) * 100}%`, background: brandColor(raffle.imagen_url) }} /></td>
                    <td className="num font-semibold">{raffle.total.toLocaleString('es-PE')}</td>
                    <td className="num max-sm:hidden">{data.totalParticipants ? `${Math.round((raffle.total / data.totalParticipants) * 100)}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
    </div>
  );
}
