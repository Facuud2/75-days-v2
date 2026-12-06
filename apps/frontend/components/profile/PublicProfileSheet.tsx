'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import BottomSheet from './BottomSheet';
import { userService, type PublicProfileSettings } from '@/lib/api/users';
import { normalizePublicHandle, validatePublicHandle } from '@/lib/utils/publicHandle';

interface PublicProfileSheetProps {
  open: boolean;
  onClose: () => void;
  initialSettings: PublicProfileSettings;
  suggestedName: string;
  onSaved: (next: PublicProfileSettings) => void;
}

export default function PublicProfileSheet({
  open,
  onClose,
  initialSettings,
  suggestedName,
  onSaved,
}: PublicProfileSheetProps) {
  const defaultSuggested = normalizePublicHandle(suggestedName);
  const [enabled, setEnabled] = useState(initialSettings.enabled);
  const [handleInput, setHandleInput] = useState(
    initialSettings.handle || (defaultSuggested.length >= 3 ? defaultSuggested : '')
  );
  const [showChallenge, setShowChallenge] = useState(initialSettings.showChallenge);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const normalizedPreview = normalizePublicHandle(handleInput);
  const validation = handleInput.trim()
    ? validatePublicHandle(handleInput)
    : { ok: false as const, error: 'Elegí un handle de 3 a 24 caracteres.' };

  const publicUrl =
    typeof window !== 'undefined' && normalizedPreview
      ? `${window.location.origin}/u/${normalizedPreview}`
      : `/u/${normalizedPreview}`;

  const handleSave = async () => {
    if (saving) return;
    if (enabled && !validation.ok) {
      toast.error(validation.error);
      return;
    }
    if (handleInput.trim() && !validation.ok) {
      toast.error(validation.error);
      return;
    }

    setSaving(true);
    try {
      const res = await userService.updatePublicProfile({
        enabled,
        handle: validation.ok ? validation.handle : null,
        showChallenge,
      });
      onSaved(res.publicProfile);
      toast.success(
        res.publicProfile.enabled
          ? 'Perfil público actualizado.'
          : 'Perfil público desactivado.'
      );
      onClose();
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos guardar tu configuración.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    if (!normalizedPreview || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast.success('Link público copiado.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('No pudimos copiar el link.');
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Link público"
      description="Compartí tu nivel, cosméticos y vitrina de logros sin exponer datos privados."
    >
      <div className="space-y-4">
        <div className="pv2-inset flex items-center justify-between gap-3 p-3.5">
          <div className="flex items-start gap-2.5">
            {enabled ? (
              <Globe size={18} style={{ color: 'var(--accent-text)' }} className="mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <Lock size={18} style={{ color: 'var(--text-muted)' }} className="mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Perfil público activo
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Nunca mostramos tu email, peso, fotos privadas ni comidas.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled((prev) => !prev)}
            className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors"
            style={{
              backgroundColor: enabled ? 'var(--accent-fill)' : 'var(--surface-card)',
              borderColor: enabled ? 'var(--accent-fill)' : 'var(--border-control)',
            }}
          >
            <span
              className="inline-block h-5 w-5 rounded-full transition-transform"
              style={{
                backgroundColor: enabled ? 'var(--on-accent)' : 'var(--text-muted)',
                transform: enabled ? 'translateX(22px)' : 'translateX(3px)',
              }}
            />
          </button>
        </div>

        <div>
          <label
            htmlFor="public-handle-input"
            className="block text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-secondary)' }}
          >
            Tu @handle público
          </label>
          <div
            className="mt-1.5 flex items-center rounded-xl border px-3 py-2"
            style={{
              backgroundColor: 'var(--surface-inset)',
              borderColor:
                handleInput.trim() && !validation.ok
                  ? 'var(--status-danger)'
                  : 'var(--border-control)',
            }}
          >
            <span className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
              @
            </span>
            <input
              id="public-handle-input"
              type="text"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              placeholder="tu-nombre"
              maxLength={40}
              autoCapitalize="none"
              autoCorrect="off"
              className="ml-1 w-full bg-transparent text-sm outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
          {handleInput.trim() && !validation.ok ? (
            <p className="mt-1 text-xs" style={{ color: 'var(--status-danger)' }}>
              {validation.error}
            </p>
          ) : normalizedPreview ? (
            <p className="pv2-mono mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              URL: /u/{normalizedPreview}
            </p>
          ) : null}
        </div>

        <label className="pv2-inset flex cursor-pointer items-center justify-between gap-3 p-3.5">
          <div>
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              Mostrar progreso del reto activo
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Día actual, dificultad y racha del reto en curso.
            </p>
          </div>
          <input
            type="checkbox"
            checked={showChallenge}
            onChange={(e) => setShowChallenge(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent-fill)]"
          />
        </label>

        {initialSettings.enabled && initialSettings.handle ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="pv2-ghost flex-1"
            >
              {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              {copied ? 'Copiado' : 'Copiar link'}
            </button>
            <a
              href={`/u/${initialSettings.handle}`}
              target="_blank"
              rel="noopener noreferrer"
              className="pv2-ghost flex-1"
            >
              <ExternalLink size={15} aria-hidden="true" />
              Abrir vista pública
            </a>
          </div>
        ) : null}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="w-full rounded-2xl px-4 py-3 text-sm font-semibold transition-transform active:scale-[0.99] disabled:opacity-60"
          style={{
            backgroundColor: 'var(--accent-fill)',
            color: 'var(--on-accent)',
          }}
        >
          {saving ? 'Guardando...' : 'Guardar configuración'}
        </button>
      </div>
    </BottomSheet>
  );
}
