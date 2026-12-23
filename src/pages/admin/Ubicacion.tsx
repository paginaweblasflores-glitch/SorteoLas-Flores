import { useEffect, useState } from 'react';
import { getBrand } from '../../assets/raffleLogos';
import { DEFAULT_BUSINESSES, hasCoordinates, isGoogleMapsUrl, loadBusinesses, RADIUS_OPTIONS, saveBusinesses, type Business } from '../../lib/businesses';
import { CardSave, Icon, Notice, PageHeader, type SaveStatus } from './ui';

/*
  Datos de los negocios: Las Flores y Umaru.
  La información se comparte con "QR de Google Maps" (mismo registro en Supabase).
*/

type Field = { key: keyof Business; label: string; type?: string; placeholder?: string; wide?: boolean };

const CONTACT_FIELDS: Field[] = [
  { key: 'name', label: 'Nombre', wide: true },
  { key: 'address', label: 'Dirección', wide: true },
  { key: 'phones', label: 'Teléfonos', type: 'tel', placeholder: '+51 999 999 999 / +51 988 888 888' },
  { key: 'email', label: 'Correo', type: 'email' },
  { key: 'hours', label: 'Horario de atención', wide: true },
];

const LINK_FIELDS: Field[] = [
  { key: 'mapsUrl', label: 'Google Maps', type: 'url', placeholder: 'https://maps.app.goo.gl/…', wide: true },
  { key: 'website', label: 'Sitio web', type: 'url', wide: true },
  { key: 'facebook', label: 'Facebook', type: 'url' },
  { key: 'instagram', label: 'Instagram', type: 'url' },
  { key: 'tiktok', label: 'TikTok', type: 'url', placeholder: 'Opcional' },
];

function Input({ field, value, invalid, onChange }: { field: Field; value: string; invalid?: string; onChange: (value: string) => void }) {
  return (
    <label className={`block text-sm font-medium ${field.wide ? 'sm:col-span-2' : ''}`}>
      {field.label}
      <input type={field.type ?? 'text'} value={value} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} aria-invalid={Boolean(invalid)} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm" />
      {invalid && <span role="alert" className="mt-1 block text-xs" style={{ color: 'var(--color-admin-danger)' }}>{invalid}</span>}
    </label>
  );
}

function LocationSection({ business, onChange }: { business: Business; onChange: (field: keyof Business, value: string) => void }) {
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');
  const ready = hasCoordinates(business);

  function useCurrentLocation() {
    if (!navigator.geolocation) { setLocError('Este navegador no permite obtener la ubicación.'); return; }
    setLocating(true);
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange('lat', position.coords.latitude.toFixed(6));
        onChange('lng', position.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => { setLocating(false); setLocError('No se pudo obtener la ubicación. Revisa el permiso de ubicación del navegador.'); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  /** Acepta "-13.1601, -74.2233" pegado desde Google Maps en el campo de latitud. */
  function onLatChange(value: string) {
    const match = value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (match) { onChange('lat', match[1]); onChange('lng', match[2]); return; }
    onChange('lat', value);
  }

  return (
    <section className="card p-5">
      <h3>Sorteos solo en el local</h3>
      <p className="note mt-0.5 text-sm">Punto del local y distancia permitida. Se usa en los sorteos marcados «Solo en el local».</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium">Latitud
          <input inputMode="decimal" value={business.lat} onChange={(event) => onLatChange(event.target.value)} placeholder="-13.16…" className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm" />
        </label>
        <label className="block text-sm font-medium">Longitud
          <input inputMode="decimal" value={business.lng} onChange={(event) => onChange('lng', event.target.value)} placeholder="-74.22…" className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm" />
        </label>
        <label className="block text-sm font-medium">Distancia permitida
          <select value={business.radius} onChange={(event) => onChange('radius', event.target.value)} className="ed-input mt-1.5 min-h-11 w-full border px-3 text-sm">
            {RADIUS_OPTIONS.map((meters) => <option key={meters} value={String(meters)}>{meters} m{meters === (business.brand === 'umaru' ? 500 : 300) ? ' (recomendado)' : ''}</option>)}
          </select>
        </label>
      </div>
      {!ready && <p className="mt-3 text-sm font-medium" style={{ color: 'var(--color-admin-warning)' }}>Sin coordenadas: los sorteos «Solo en el local» de este negocio aceptarán a cualquiera.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={useCurrentLocation} disabled={locating} className="btn btn-secondary"><Icon name="target" />{locating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}</button>
        {ready && <a href={`https://www.google.com/maps?q=${business.lat},${business.lng}`} target="_blank" rel="noreferrer" className="btn btn-secondary"><Icon name="pin" />Comprobar en el mapa</a>}
      </div>
      {locError && <p role="alert" className="mt-2 text-sm" style={{ color: 'var(--color-admin-danger)' }}>{locError}</p>}
      <p className="note mt-3 text-xs">Pulsa «Usar mi ubicación actual» estando dentro del local. También puedes copiar las coordenadas en Google Maps y pegarlas en «Latitud».</p>
    </section>
  );
}

function BusinessForm({ business, onChange }: { business: Business; onChange: (field: keyof Business, value: string) => void }) {
  const mapsError = business.mapsUrl.trim() && !isGoogleMapsUrl(business.mapsUrl.trim()) ? 'Debe ser un enlace de Google Maps (https).' : '';
  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-6">
        <section className="card p-5">
          <h3>Contacto</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {CONTACT_FIELDS.map((field) => <Input key={field.key} field={field} value={business[field.key]} onChange={(value) => onChange(field.key, value)} />)}
          </div>
        </section>
        <section className="card p-5">
          <h3>Enlaces</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {LINK_FIELDS.map((field) => (
              <Input key={field.key} field={field} value={business[field.key]} invalid={field.key === 'mapsUrl' ? mapsError : undefined} onChange={(value) => onChange(field.key, value)} />
            ))}
          </div>
        </section>
      </div>
      <LocationSection business={business} onChange={onChange} />
    </div>
  );
}

export default function AdminUbicacion() {
  const [businesses, setBusinesses] = useState<[Business, Business]>(DEFAULT_BUSINESSES);
  const [saved, setSaved] = useState<[Business, Business]>(DEFAULT_BUSINESSES);
  const [loading, setLoading] = useState(true);
  const [savingIndex, setSavingIndex] = useState<0 | 1 | null>(null);
  const [status, setStatus] = useState<[SaveStatus, SaveStatus]>([null, null]);
  const [loadError, setLoadError] = useState('');
  const [index, setIndex] = useState<0 | 1>(0);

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

  function setCardStatus(index: 0 | 1, value: SaveStatus) {
    setStatus((current) => (index === 0 ? [value, current[1]] : [current[0], value]));
  }

  function update(index: 0 | 1, field: keyof Business, value: string) {
    setBusinesses((current) => {
      const next: [Business, Business] = [{ ...current[0] }, { ...current[1] }];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
    setCardStatus(index, null);
  }

  function discard(index: 0 | 1) {
    setBusinesses((current) => {
      const next: [Business, Business] = [{ ...current[0] }, { ...current[1] }];
      next[index] = { ...saved[index] };
      return next;
    });
    setCardStatus(index, null);
  }

  async function saveCard(index: 0 | 1) {
    const business = businesses[index];
    if (!business.name.trim() || !business.address.trim()) { setCardStatus(index, { tone: 'error', text: 'El nombre y la dirección son obligatorios.' }); return; }
    if ((business.lat.trim() || business.lng.trim()) && !hasCoordinates(business)) { setCardStatus(index, { tone: 'error', text: 'Revisa las coordenadas: deben ser números (por ejemplo -13.16 y -74.22).' }); return; }
    if (business.mapsUrl.trim() && !isGoogleMapsUrl(business.mapsUrl.trim())) { setCardStatus(index, { tone: 'error', text: 'El enlace de Google Maps no es válido.' }); return; }
    // Solo se guardan los cambios de esta tarjeta; el otro negocio conserva lo guardado.
    const toSave: [Business, Business] = [{ ...saved[0] }, { ...saved[1] }];
    toSave[index] = { ...business };
    setSavingIndex(index);
    const error = await saveBusinesses(toSave);
    setSavingIndex(null);
    setCardStatus(index, error ? { tone: 'error', text: error } : { tone: 'ok', text: 'Cambios guardados.' });
    if (!error) setSaved(toSave);
  }

  const isDirty = (item: 0 | 1) => JSON.stringify(businesses[item]) !== JSON.stringify(saved[item]);

  return (
    <div className="space-y-6">
      <PageHeader title="Datos de los negocios">El enlace de Google Maps es el mismo que usan los códigos QR.</PageHeader>
      {loadError && <Notice tone="error">{loadError}</Notice>}

      {loading ? <div role="status" aria-label="Cargando" className="skeleton h-96" /> : <>
        {/* Fijo arriba: los botones de guardar quedan siempre a la vista. */}
        <div className="sticky -top-5 z-10 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b lg:-top-7" style={{ background: 'var(--color-admin-bg)', borderColor: '#cfc4b9' }}>
        <div role="tablist" aria-label="Negocio" className="tabs border-b-0 pt-2">
          {([0, 1] as const).map((item) => {
            const brand = getBrand(businesses[item].brand);
            return (
              <button key={item} type="button" role="tab" aria-selected={index === item} onClick={() => setIndex(item)} className="tab !gap-3">
                <img src={brand.logo} alt="" className="h-7 w-auto" />{brand.label}
                {isDirty(item) && <span className="h-2 w-2 rounded-full" role="img" aria-label="Con cambios sin guardar" title="Con cambios sin guardar" style={{ background: 'var(--color-admin-warning)' }} />}
              </button>
            );
          })}
        </div>
        <div className="pb-2"><CardSave dirty={isDirty(index)} saving={savingIndex === index} status={status[index]} label="Guardar cambios" onSave={() => void saveCard(index)} onDiscard={() => discard(index)} /></div>
        </div>
        <BusinessForm key={index} business={businesses[index]} onChange={(field, value) => update(index, field, value)} />
      </>}
    </div>
  );
}
