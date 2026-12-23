/**
 * Envío del formulario público. Nunca se queda esperando: cada intento tiene un límite de tiempo
 * y se repite solo si la conexión falla. Repetir es seguro porque `p_request_id` identifica el
 * envío: si el primero sí se guardó, el servidor responde bien sin crear otro participante.
 */
export type RegistroError = { code: string; message: string };

const INTENTOS = 3;
const LIMITE_MS = 12_000;
const PAUSA_MS = 1_200;

export async function registrarParticipacion(datos: Record<string, unknown> & { p_request_id: string }): Promise<RegistroError | null> {
  let sinRespuesta = false;
  for (let intento = 1; intento <= INTENTOS; intento += 1) {
    if (intento > 1) await new Promise((resolve) => setTimeout(resolve, PAUSA_MS));
    const resultado = await enviar(datos);
    if (resultado === 'ok') return null;
    if (resultado === 'sin-respuesta') {
      sinRespuesta = true;
      continue;
    }
    // "Ya registrado" justo después de un intento sin respuesta puede ser ese mismo envío:
    // se consulta otra vez y, si lo es, el servidor lo reconoce por su identificador.
    if (resultado.code === '23505' && sinRespuesta && intento < INTENTOS) continue;
    return resultado;
  }
  return { code: 'sin-conexion', message: 'sin respuesta del servidor' };
}

async function enviar(datos: Record<string, unknown>): Promise<'ok' | 'sin-respuesta' | RegistroError> {
  const control = new AbortController();
  const limite = setTimeout(() => control.abort(), LIMITE_MS);
  try {
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
    const respuesta = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/registrar_participacion`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
      signal: control.signal,
    });
    if (respuesta.ok) return 'ok';
    const detalle = (await respuesta.json().catch(() => null)) as Partial<RegistroError> | null;
    // 5xx: el servidor no pudo atender en ese momento; vale la pena repetir.
    if (respuesta.status >= 500 || !detalle) return 'sin-respuesta';
    return { code: detalle.code ?? '', message: detalle.message ?? '' };
  } catch {
    return 'sin-respuesta';
  } finally {
    clearTimeout(limite);
  }
}
