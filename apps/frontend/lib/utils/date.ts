import { format } from 'date-fns';

/**
 * Fecha local en formato `YYYY-MM-DD`.
 *
 * `new Date().toISOString().split('T')[0]` devuelve la fecha UTC: en husos
 * negativos, después de las 21:00 registra el día siguiente (F-41).
 */
export function getLocalDateString(date: Date = new Date()): string {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Calcula `YYYY-MM-DD` usando el `timezoneOffset` bloqueado en servidor (si está
 * disponible) y el desfase de reloj respecto al servidor (`serverClockSkewMs`),
 * evitando que un emulador en UTC o un cambio de reloj local desincronicen el día.
 */
export function getAuthoritativeDateString(
  timezoneOffset?: number | null,
  serverClockSkewMs = 0,
  nowMs: number = Date.now()
): string {
  const safeSkew = Number.isFinite(serverClockSkewMs) ? serverClockSkewMs : 0;
  const correctedNow = nowMs + safeSkew;
  if (typeof timezoneOffset === 'number' && Number.isFinite(timezoneOffset)) {
    return new Date(correctedNow - timezoneOffset * 60_000)
      .toISOString()
      .slice(0, 10);
  }
  return format(new Date(correctedNow), 'yyyy-MM-dd');
}

/**
 * Milisegundos restantes hasta la próxima medianoche en el huso autoritativo.
 */
export function msUntilNextAuthoritativeMidnight(
  timezoneOffset?: number | null,
  serverClockSkewMs = 0,
  nowMs: number = Date.now()
): number {
  const safeSkew = Number.isFinite(serverClockSkewMs) ? serverClockSkewMs : 0;
  const correctedNow = nowMs + safeSkew;
  if (typeof timezoneOffset === 'number' && Number.isFinite(timezoneOffset)) {
    const shifted = correctedNow - timezoneOffset * 60_000;
    const msIntoDay = ((shifted % 86_400_000) + 86_400_000) % 86_400_000;
    return Math.max(1_000, 86_400_000 - msIntoDay + 1_000);
  }
  const localNow = new Date(correctedNow);
  const nextMidnight = new Date(
    localNow.getFullYear(),
    localNow.getMonth(),
    localNow.getDate() + 1,
    0,
    0,
    1
  );
  return Math.max(1_000, nextMidnight.getTime() - correctedNow);
}

/**
 * Parsea `YYYY-MM-DD` como fecha local, o un timestamp ISO global (UTC / offset)
 * convirtiéndolo al día calendario local del huso horario del usuario.
 */
export function parseLocalDate(dateStr: string): Date {
  const trimmed = dateStr.trim();
  if (/[T\s]\d{2}:\d{2}/.test(trimmed) || /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const instant = new Date(trimmed);
    if (!Number.isNaN(instant.getTime())) {
      return new Date(instant.getFullYear(), instant.getMonth(), instant.getDate());
    }
  }
  const [year, month, day] = trimmed.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}
