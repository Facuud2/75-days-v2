/**
 * The API returns English messages for the auth endpoints. Map the ones a
 * person can actually act on; leave anything else untouched rather than
 * hiding an unexpected server message.
 */
const KNOWN_MESSAGES: Array<[RegExp, string]> = [
  [/invalid credentials/i, 'Correo o contraseña incorrectos'],
  [
    /(email|user).*(already exists|already registered|in use)/i,
    'Ya existe una cuenta con ese correo electrónico',
  ],
  [/registration failed/i, 'No pudimos crear tu cuenta. Inténtalo de nuevo.'],
  [/login failed/i, 'No pudimos iniciar sesión. Inténtalo de nuevo.'],
  [/invalid google token/i, 'No pudimos verificar tu cuenta de Google. Inténtalo de nuevo.'],
  [/google email is not verified/i, 'Tu cuenta de Google debe tener un correo verificado.'],
  [
    /(failed to fetch|network error|networkerror)/i,
    'No pudimos conectar con el servidor. Revisa tu conexión.',
  ],
  [
    /api request failed with status 5\d\d/i,
    'Algo salió mal de nuestro lado. Inténtalo de nuevo.',
  ],
  [
    /too many (authentication )?attempts/i,
    'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  ],
  [
    /validation failed.*password.*(too small|>=?\s*[68]|at least)/i,
    'La contraseña debe tener al menos 6 caracteres.',
  ],
  [/validation failed.*email/i, 'Ingresá un correo electrónico válido.'],
  [/validation failed.*name/i, 'Ingresá un nombre válido.'],
  [/^validation failed/i, 'Revisá los datos ingresados e inténtalo de nuevo.'],
];

export function isGoogleAccountExistsError(
  message: string | null | undefined
): boolean {
  if (!message) return false;
  return /GOOGLE_ACCOUNT_EXISTS/i.test(message);
}

export function formatAuthError(
  message: string | null | undefined
): string | null {
  if (!message) return null;
  if (isGoogleAccountExistsError(message)) return null;

  for (const [pattern, replacement] of KNOWN_MESSAGES) {
    if (pattern.test(message)) return replacement;
  }

  return message;
}
