import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { getBrand } from '../../assets/raffleLogos';
import { BrandMark, CardSave, Icon, Notice, PageHeader, type SaveStatus } from './ui';
import { DEFAULT_BUSINESSES, isGoogleMapsUrl, loadBusinesses, saveBusinesses, type Business } from '../../lib/businesses';

/*
  QR de Google Maps de cada negocio. Usa los mismos datos que "Datos de los negocios":
  aquí solo se ajusta el enlace de Google Maps y se descarga el QR.
*/

function slugify(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function QrCard({ business, onMapsUrl, dirty, saving, status, onSave, onDiscard }: {
  business: Business; onMapsUrl: (value: string) => void;
  dirty: boolean; saving: boolean; status: SaveStatus; onSave: () => void; onDiscard: () => void;
}) {
  const brand = getBrand(business.brand);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const url = business.mapsUrl.trim();
  const invalid = url && !isGoogleMapsUrl(url) ? 'Pega un enlace https de Google Maps.' : '';

  useEffect(() => {
    let cancelled = false;
    if (!url || invalid) { setQr(''); return () => { cancelled = true; }; }
    QRCode.toDataURL(url, { width: 560, margin: 2, errorCorrectionLevel: 'H', color: { dark: '#1c1917', light: '#ffffff' } })
      .then((dataUrl) => { if (!cancelled) setQr(dataUrl); })
      .catch(() => { if (!cancelled) setQr(''); });
    return () => { cancelled = true; };
  }, [url, invalid]);

  async function copyLink() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section className="card flex min-w-0 flex-col">
      <header className="flex items-center gap-4 p-5 pb-0">
        <BrandMark imagenUrl={brand.key} className="h-12 w-20" />
        <div className="min-w-0">
          <h2 className="text-base font-bold leading-tight">{business.name}</h2>
          <p className="note mt-0.5 truncate text-xs">{business.address}</p>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-4 p-5">
        <label className="block text-sm font-medium">
          Enlace de Google Maps
          <input type="url" value={business.mapsUrl} onChange={(event) => onMapsUrl(event.target.value)} placeholder="https://maps.app.goo.gl/…" aria-invalid={Boolean(invalid)} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm" />
          {invalid && <span role="alert" className="mt-1 block text-xs" style={{ color: 'var(--color-admin-danger)' }}>{invalid}</span>}
        </label>
        <CardSave dirty={dirty} saving={saving} status={status} label="Guardar enlace" onSave={onSave} onDiscard={onDiscard} />

        <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-xl p-5" style={{ background: 'var(--color-admin-soft)' }}>
          {qr ? (
            <>
              <img src={qr} alt={`Código QR de ${business.name}`} className="h-52 w-52 rounded-lg border bg-white p-2" style={{ borderColor: 'var(--color-admin-border)' }} />
              <div className="flex flex-wrap justify-center gap-2">
                <a href={qr} download={`qr-${slugify(business.name) || business.brand}.png`} className="btn btn-primary"><Icon name="download" />Descargar PNG</a>
                <button type="button" onClick={() => void copyLink()} className="btn btn-secondary"><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copiado' : 'Copiar enlace'}</button>
                <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary"><Icon name="external" />Probar</a>
              </div>
            </>
          ) : (
            <p className="note py-10 text-center text-sm">Pega el enlace de Google Maps para generar el QR.</p>
          )}
        </div>
      </div>
    </section>
  );
}

export default function AdminQR() {
  const [businesses, setBusinesses] = useState<[Business, Business]>(DEFAULT_BUSINESSES);
  const [saved, setSaved] = useState<[Business, Business]>(DEFAULT_BUSINESSES);
  const [loading, setLoading] = useState(true);
  const [savingIndex, setSavingIndex] = useState<0 | 1 | null>(null);
  const [status, setStatus] = useState<[SaveStatus, SaveStatus]>([null, null]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void loadBusinesses().then(({ businesses: loaded, error }) => {
      if (cancelled) return;
      setBusinesses(loaded);
      setSaved(loaded);
      setLoadError(error);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  function setMapsUrl(index: 0 | 1, value: string) {
    setBusinesses((current) => {
      const next: [Business, Business] = [{ ...current[0] }, { ...current[1] }];
      next[index] = { ...next[index], mapsUrl: value };
      return next;
    });
    setStatus((current) => (index === 0 ? [null, current[1]] : [current[0], null]));
  }

  function discard(index: 0 | 1) {
    setMapsUrl(index, saved[index].mapsUrl);
  }

  async function saveCard(index: 0 | 1) {
    if (!isGoogleMapsUrl(businesses[index].mapsUrl.trim())) {
      setStatus((current) => (index === 0 ? [{ tone: 'error', text: 'Pega un enlace https de Google Maps.' }, current[1]] : [current[0], { tone: 'error', text: 'Pega un enlace https de Google Maps.' }]));
      return;
    }
    // Solo se guarda el enlace de esta tarjeta; el otro negocio conserva lo guardado.
    const toSave: [Business, Business] = [{ ...saved[0] }, { ...saved[1] }];
    toSave[index] = { ...toSave[index], mapsUrl: businesses[index].mapsUrl.trim() };
    setSavingIndex(index);
    const error = await saveBusinesses(toSave);
    setSavingIndex(null);
    const result: SaveStatus = error ? { tone: 'error', text: error } : { tone: 'ok', text: 'Enlace guardado.' };
    setStatus((current) => (index === 0 ? [result, current[1]] : [current[0], result]));
    if (!error) setSaved(toSave);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="QR de Google Maps">Cada código abre la ubicación del negocio en Google Maps.</PageHeader>
      {loading && <p role="status" className="note text-sm">Cargando…</p>}
      {loadError && <Notice tone="error">{loadError}</Notice>}

      <div className="grid gap-6 lg:grid-cols-2">
        {([0, 1] as const).map((index) => (
          <QrCard
            key={index}
            business={businesses[index]}
            onMapsUrl={(value) => setMapsUrl(index, value)}
            dirty={businesses[index].mapsUrl !== saved[index].mapsUrl}
            saving={savingIndex === index}
            status={status[index]}
            onSave={() => void saveCard(index)}
            onDiscard={() => discard(index)}
          />
        ))}
      </div>

      <details className="card px-5 py-4 text-sm">
        <summary className="cursor-pointer font-semibold">¿Cómo obtengo el enlace exacto de Google Maps?</summary>
        <p className="note mt-2 max-w-[75ch]">Abre Google Maps, busca el negocio, toca «Compartir» y copia el enlace (empieza con https://maps.app.goo.gl/). Pégalo aquí y pulsa «Guardar enlace». Así el QR abre la ficha exacta del negocio en lugar de una búsqueda.</p>
      </details>
    </div>
  );
}
