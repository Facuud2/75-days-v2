export const RESERVED_PUBLIC_HANDLES = new Set([
  'admin',
  'api',
  'app',
  'auth',
  'calendar',
  'dashboard',
  'dev',
  'fitness',
  'health',
  'legal',
  'login',
  'nutrition',
  'onboarding',
  'profile',
  'register',
  'settings',
  'squad',
  'support',
  'u',
  'user',
  'users',
  'www',
  '75days',
]);

const HANDLE_REGEX = /^[a-z0-9](?:[a-z0-9-]{1,22}[a-z0-9])$/;

export function normalizePublicHandle(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function validatePublicHandle(
  raw: string
): { ok: true; handle: string } | { ok: false; error: string } {
  const handle = normalizePublicHandle(raw);

  if (handle.length < 3 || handle.length > 24) {
    return {
      ok: false,
      error: 'El handle debe tener entre 3 y 24 caracteres.',
    };
  }

  if (!HANDLE_REGEX.test(handle)) {
    return {
      ok: false,
      error: 'Usá solo letras minúsculas, números y guiones medios (sin guión al inicio o final).',
    };
  }

  if (RESERVED_PUBLIC_HANDLES.has(handle)) {
    return {
      ok: false,
      error: 'Ese nombre está reservado. Elegí otro handle.',
    };
  }

  return { ok: true, handle };
}
