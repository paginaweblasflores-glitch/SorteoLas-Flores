import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { DEFAULT_BUSINESSES, loadBusinesses, saveBusinesses, type Business } from '../../lib/businesses';

type SlotIndex = 0 | 1;
type SaveStatus = { tone: 'ok' | 'error'; text: string } | null;
type TripadvisorField = 'tripadvisorName' | 'tripadvisorUrl';

function brandForName(name: string) {
  const normalized = name.toLocaleLowerCase();
  if (normalized.includes('umaru')) {
    return { color: '#bd8048', logo: '/umaru-color.png', type: 'umaru' as const };
  }
  if (normalized.includes('flores')) {
    return { color: '#2d4a31', logo: '/marca/logo-circular.webp', type: 'flores' as const };
  }
  return { color: '#1c1917', logo: '', type: 'other' as const };
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo cargar el logo del negocio.'));
    image.src = src;
  });
}

async function createBrandedQr(url: string, businessName: string) {
  const brand = brandForName(businessName);
  const qrDataUrl = await QRCode.toDataURL(url, {
    width: 560,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: brand.color, light: '#ffffff' },
  });
  if (!brand.logo) return qrDataUrl;

  const [qrImage, logo] = await Promise.all([loadImage(qrDataUrl), loadImage(brand.logo)]);
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 560;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar la imagen del código QR.');

  context.drawImage(qrImage, 0, 0, canvas.width, canvas.height);
  const badgeSize = 148;
  const badgeX = (canvas.width - badgeSize) / 2;
  const badgeY = (canvas.height - badgeSize) / 2;
  context.beginPath();
  context.arc(canvas.width / 2, canvas.height / 2, badgeSize / 2, 0, Math.PI * 2);
  context.fillStyle = '#ffffff';
  context.fill();

  if (brand.type === 'umaru') {
    const sourceX = logo.naturalWidth * 0.27;
    const sourceY = 0;
    const sourceWidth = logo.naturalWidth * 0.48;
    const sourceHeight = logo.naturalHeight * 0.64;
    const eagleSize = 104;
    context.drawImage(
      logo,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      (canvas.width - eagleSize) / 2,
      (canvas.height - eagleSize) / 2,
      eagleSize,
      eagleSize,
    );
  } else {
    context.drawImage(logo, badgeX + 3, badgeY + 3, badgeSize - 6, badgeSize - 6);
  }

  return canvas.toDataURL('image/png');
}

function getUrlError(value: string) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? '' : 'La dirección debe comenzar con https://.';
  } catch {
    return 'Ingresa una dirección URL válida (https://…).';
  }
}

function QrCard({
  business,
  savedBusiness,
  index,
  dirty,
  saving,
  saveDisabled,
  status,
  onChange,
  onSave,
  onDiscard,
}: {
  business: Business;
  savedBusiness: Business;
  index: SlotIndex;
  dirty: boolean;
  saving: boolean;
  saveDisabled: boolean;
  status: SaveStatus;
  onChange: (field: TripadvisorField, value: string) => void;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const [qr, setQr] = useState('');
  const [generationError, setGenerationError] = useState('');
  const url = savedBusiness.tripadvisorUrl.trim();
  const urlError = getUrlError(url);
  const label = business.tripadvisorName.trim() || `QR Tipadvisor ${index + 1}`;
  const savedLabel = savedBusiness.tripadvisorName.trim() || `QR Tipadvisor ${index + 1}`;

  useEffect(() => {
    let cancelled = false;
    setQr('');
    setGenerationError('');
    if (!url || urlError) return () => { cancelled = true; };

    createBrandedQr(url, savedLabel)
      .then((dataUrl) => {
        if (!cancelled) setQr(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setGenerationError('No se pudo generar el código QR guardado.');
      });

    return () => { cancelled = true; };
  }, [url, urlError, savedLabel]);

  return (
    <section className="flex flex-col rounded-2xl border" style={{ background: 'var(--color-admin-card)', borderColor: 'var(--color-admin-border)' }}>
      <header className="border-b px-5 py-4" style={{ borderColor: 'var(--color-admin-border)' }}>
        <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--color-admin-text)' }}>{label}</h2>
      </header>

      <div className="flex flex-1 flex-col gap-5 p-5">
        <label className="block text-xs" style={{ color: 'var(--color-admin-muted)' }}>
          Nombre del negocio
          <input
            type="text"
            value={business.tripadvisorName}
            onChange={(event) => onChange('tripadvisorName', event.target.value)}
            placeholder="Ej. Restaurante Las Flores"
            className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none transition-colors focus:border-[var(--color-admin-text)]"
            style={{ background: 'var(--color-admin-bg)', borderColor: 'var(--color-admin-border)', color: 'var(--color-admin-text)' }}
          />
        </label>

        <label className="block text-xs" style={{ color: 'var(--color-admin-muted)' }}>
          URL de Tripadvisor
          <input
            type="url"
            value={business.tripadvisorUrl}
            onChange={(event) => onChange('tripadvisorUrl', event.target.value)}
            placeholder="https://www.tripadvisor.com/…"
            aria-invalid={Boolean(urlError)}
            className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none transition-colors focus:border-[var(--color-admin-text)]"
            style={{ background: 'var(--color-admin-bg)', borderColor: urlError ? 'var(--color-admin-danger)' : 'var(--color-admin-border)', color: 'var(--color-admin-text)' }}
          />
          {urlError && <span role="alert" className="mt-1 block" style={{ color: 'var(--color-admin-danger)' }}>{urlError}</span>}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {(dirty || status) && (
            <>
              {dirty && (
                <>
                  <button
                    type="button"
                    onClick={onSave}
                    disabled={saving || saveDisabled}
                    className="rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60"
                    style={{ background: 'var(--color-admin-primary)', color: '#fffaf8' }}
                  >
                    {saving ? 'Guardando…' : 'Guardar'}
                  </button>
                  <button
                    type="button"
                    onClick={onDiscard}
                    disabled={saving}
                    className="rounded-lg border px-4 py-2 text-sm disabled:opacity-60"
                    style={{ borderColor: 'var(--color-admin-border)', color: 'var(--color-admin-text)' }}
                  >
                    Descartar
                  </button>
                </>
              )}
              {status && (
                <p role={status.tone === 'error' ? 'alert' : 'status'} className="text-xs" style={{ color: status.tone === 'error' ? 'var(--color-admin-danger)' : 'var(--color-admin-success)' }}>
                  {status.text}
                </p>
              )}
            </>
          )}
        </div>

        {dirty && (
          <p className="text-xs" style={{ color: 'var(--color-admin-muted)' }}>
            El QR guardado se mantiene activo hasta que guardes los cambios.
          </p>
        )}

        <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-xl p-5" style={{ background: 'var(--color-admin-bg)' }}>
          {qr ? (
            <>
              <img src={qr} alt={`Código QR de ${savedLabel}`} className="h-52 w-52 rounded-lg bg-white p-2" />
              <div className="flex flex-wrap justify-center gap-2">
                <a
                  href={qr}
                  download={`qr-${savedLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
                  className="rounded-lg px-4 py-2 text-sm font-semibold"
                  style={{ background: 'var(--color-admin-primary)', color: '#fffaf8' }}
                >
                  Descargar PNG
                </a>
                <a href={url} target="_blank" rel="noreferrer" className="rounded-lg border px-4 py-2 text-sm" style={{ borderColor: 'var(--color-admin-border)', color: 'var(--color-admin-text)' }}>
                  Probar enlace
                </a>
              </div>
            </>
          ) : generationError ? (
            <p role="alert" className="text-center text-sm" style={{ color: 'var(--color-admin-danger)' }}>{generationError}</p>
          ) : (
            <p className="py-10 text-center text-sm" style={{ color: 'var(--color-admin-muted)' }}>
              {url && !urlError ? 'Generando código QR…' : 'Guarda el nombre del negocio y una URL https para generar el QR.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default function AdminTripadvisorQR() {
  const [businesses, setBusinesses] = useState<[Business, Business]>(DEFAULT_BUSINESSES);
  const [saved, setSaved] = useState<[Business, Business]>(DEFAULT_BUSINESSES);
  const [loading, setLoading] = useState(true);
  const [savingIndex, setSavingIndex] = useState<SlotIndex | null>(null);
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

  function setField(index: SlotIndex, field: TripadvisorField, value: string) {
    setBusinesses((current) => {
      const next: [Business, Business] = [{ ...current[0] }, { ...current[1] }];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
    setStatus((current) => (index === 0 ? [null, current[1]] : [current[0], null]));
  }

  function discard(index: SlotIndex) {
    setBusinesses((current) => {
      const next: [Business, Business] = [{ ...current[0] }, { ...current[1] }];
      next[index] = { ...saved[index] };
      return next;
    });
    setStatus((current) => (index === 0 ? [null, current[1]] : [current[0], null]));
  }

  async function saveCard(index: SlotIndex) {
    const business = businesses[index];
    if (!business.tripadvisorName.trim()) {
      const result: SaveStatus = { tone: 'error', text: 'Ingresa el nombre del negocio.' };
      setStatus((current) => (index === 0 ? [result, current[1]] : [current[0], result]));
      return;
    }
    if (!business.tripadvisorUrl.trim() || getUrlError(business.tripadvisorUrl.trim())) {
      const result: SaveStatus = { tone: 'error', text: 'Ingresa una URL válida que comience con https://.' };
      setStatus((current) => (index === 0 ? [result, current[1]] : [current[0], result]));
      return;
    }

    const toSave: [Business, Business] = [{ ...saved[0] }, { ...saved[1] }];
    toSave[index] = {
      ...toSave[index],
      tripadvisorName: business.tripadvisorName.trim(),
      tripadvisorUrl: business.tripadvisorUrl.trim(),
    };
    setSavingIndex(index);
    try {
      const error = await saveBusinesses(toSave);
      if (error) {
        const result: SaveStatus = { tone: 'error', text: error };
        setStatus((current) => (index === 0 ? [result, current[1]] : [current[0], result]));
        return;
      }
      setSaved(toSave);
      setBusinesses((current) => {
        const next: [Business, Business] = [{ ...current[0] }, { ...current[1] }];
        next[index] = { ...toSave[index] };
        return next;
      });
      const result: SaveStatus = { tone: 'ok', text: 'Cambios guardados.' };
      setStatus((current) => (index === 0 ? [result, current[1]] : [current[0], result]));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const result: SaveStatus = { tone: 'error', text: `No se pudieron guardar los cambios. ${message}` };
      setStatus((current) => (index === 0 ? [result, current[1]] : [current[0], result]));
    } finally {
      setSavingIndex(null);
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <p className="max-w-2xl text-sm" style={{ color: 'var(--color-admin-muted)' }}>
        Ingresa el nombre y la URL de cada negocio. Los códigos se conservan hasta que guardes una URL nueva.
      </p>
      {loading && <p role="status" className="text-sm" style={{ color: 'var(--color-admin-muted)' }}>Cargando…</p>}
      {loadError && <p role="alert" className="text-sm" style={{ color: 'var(--color-admin-danger)' }}>{loadError}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        {([0, 1] as const).map((index) => (
          <QrCard
            key={index}
            business={businesses[index]}
            savedBusiness={saved[index]}
            index={index}
            dirty={
              businesses[index].tripadvisorName !== saved[index].tripadvisorName
              || businesses[index].tripadvisorUrl !== saved[index].tripadvisorUrl
            }
            saving={savingIndex === index}
            saveDisabled={loading || Boolean(loadError) || savingIndex !== null}
            status={status[index]}
            onChange={(field, value) => setField(index, field, value)}
            onSave={() => void saveCard(index)}
            onDiscard={() => discard(index)}
          />
        ))}
      </div>
    </div>
  );
}
