import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

const qrSlots = ['QR Tipadvisor 1', 'QR Tipadvisor 2'];

function getUrlError(value: string) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? '' : 'La dirección debe comenzar con https://.';
  } catch {
    return 'Ingresa una dirección URL válida (https://…).';
  }
}

function QrCard({ label }: { label: string }) {
  const [url, setUrl] = useState('');
  const [generated, setGenerated] = useState<{ url: string; image: string } | null>(null);
  const [generationError, setGenerationError] = useState('');
  const cleanUrl = url.trim();
  const urlError = getUrlError(cleanUrl);
  const qr = generated?.url === cleanUrl ? generated.image : '';

  useEffect(() => {
    let cancelled = false;
    setGenerated(null);
    setGenerationError('');
    if (!cleanUrl || urlError) return () => { cancelled = true; };

    QRCode.toDataURL(cleanUrl, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#1c1917', light: '#ffffff' },
    })
      .then((image) => {
        if (!cancelled) setGenerated({ url: cleanUrl, image });
      })
      .catch(() => {
        if (!cancelled) setGenerationError('No se pudo generar el código QR. Verifica la dirección e inténtalo de nuevo.');
      });

    return () => { cancelled = true; };
  }, [cleanUrl, urlError]);

  return (
    <section className="flex flex-col rounded-2xl border" style={{ background: 'var(--color-admin-card)', borderColor: 'var(--color-admin-border)' }}>
      <header className="border-b px-5 py-4" style={{ borderColor: 'var(--color-admin-border)' }}>
        <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--color-admin-text)' }}>{label}</h2>
      </header>

      <div className="flex flex-1 flex-col gap-5 p-5">
        <label className="block text-xs" style={{ color: 'var(--color-admin-muted)' }}>
          URL de Tripadvisor
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.tripadvisor.com/…"
            aria-invalid={Boolean(urlError)}
            className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none transition-colors focus:border-[var(--color-admin-text)]"
            style={{ background: 'var(--color-admin-bg)', borderColor: urlError ? 'var(--color-admin-danger)' : 'var(--color-admin-border)', color: 'var(--color-admin-text)' }}
          />
          {urlError && <span role="alert" className="mt-1 block" style={{ color: 'var(--color-admin-danger)' }}>{urlError}</span>}
        </label>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-xl p-5" style={{ background: 'var(--color-admin-bg)' }}>
          {qr ? (
            <>
              <img src={qr} alt={`Código QR de ${label}`} className="h-52 w-52 rounded-lg bg-white p-2" />
              <div className="flex flex-wrap justify-center gap-2">
                <a href={qr} download={`${label.toLowerCase().replaceAll(' ', '-')}.png`} className="rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: 'var(--color-admin-primary)', color: '#fffaf8' }}>
                  Descargar PNG
                </a>
                <a href={cleanUrl} target="_blank" rel="noreferrer" className="rounded-lg border px-4 py-2 text-sm" style={{ borderColor: 'var(--color-admin-border)', color: 'var(--color-admin-text)' }}>
                  Probar enlace
                </a>
              </div>
            </>
          ) : generationError ? (
            <p role="alert" className="text-center text-sm" style={{ color: 'var(--color-admin-danger)' }}>{generationError}</p>
          ) : (
            <p className="py-10 text-center text-sm" style={{ color: 'var(--color-admin-muted)' }}>
              {cleanUrl && !urlError ? 'Generando código QR…' : 'Ingresa una URL https para generar el QR automáticamente.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default function AdminTripadvisorQR() {
  return (
    <div className="space-y-6 animate-fade-in">
      <p className="max-w-2xl text-sm" style={{ color: 'var(--color-admin-muted)' }}>
        Ingresa la dirección de cada ficha de Tripadvisor y el código QR se generará automáticamente.
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        {qrSlots.map((label) => <QrCard key={label} label={label} />)}
      </div>
    </div>
  );
}
