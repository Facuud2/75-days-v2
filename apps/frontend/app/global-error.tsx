'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[ui.global_error_boundary]', {
      digest: error.digest,
      message: error.message,
    });
  }, [error]);

  return (
    <html lang="es">
      <body className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6 font-sans antialiased">
        <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-xl text-center space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">Algo salió mal</h1>
            <p className="text-sm text-neutral-400">
              La aplicación encontró un error crítico. Intentá recargar la página.
            </p>
            {error.digest ? (
              <p className="text-xs font-mono text-neutral-500 pt-1">
                Referencia: {error.digest}
              </p>
            ) : null}
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-2 text-sm font-medium text-neutral-950 hover:opacity-90 transition-opacity"
            >
              Reintentar
            </button>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-xl border border-neutral-700 px-4 py-2 text-sm font-medium text-neutral-100 hover:bg-neutral-800 transition-colors"
            >
              Volver al inicio
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
