'use client';

import { useState } from 'react';
import { Clock, Droplet, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import BottomSheet from '@/components/profile/BottomSheet';
import {
  hydrationService,
  type HydrationDaySummary,
} from '@/lib/api/hydration';
import {
  DEFAULT_DAILY_WATER_GOAL_ML,
  DRINK_TYPE_META,
  formatHydrationVolume,
  getDrinkTypeMeta,
  HYDRATION_DRINK_TYPES,
  HYDRATION_PRESETS,
  MAX_SINGLE_HYDRATION_ML,
  MAX_WATER_GOAL_ML,
  MIN_WATER_GOAL_ML,
  type HydrationDrinkType,
} from '@/lib/utils/hydration';
import { usePlan } from '@/hooks/usePlan';

interface HydrationSheetProps {
  open: boolean;
  onClose: () => void;
  selectedDate: string;
  summary: HydrationDaySummary | null;
  onSummaryChange: (summary: HydrationDaySummary) => void;
}

function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function formatTimeHHMM(isoString: string): string {
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return '--:--';
    return dt.toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '--:--';
  }
}

export default function HydrationSheet({
  open,
  onClose,
  selectedDate,
  summary,
  onSummaryChange,
}: HydrationSheetProps) {
  const { openUpgrade } = usePlan();
  const [amountMl, setAmountMl] = useState<string>('250');
  const [drinkType, setDrinkType] = useState<HydrationDrinkType>('water');
  const [timeHHMM, setTimeHHMM] = useState<string>(() => getCurrentHHMM());
  const [notes, setNotes] = useState<string>('');
  const [goalMlInput, setGoalMlInput] = useState<string>(
    String(summary?.goalMl ?? DEFAULT_DAILY_WATER_GOAL_ML)
  );
  const [saving, setSaving] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMl = Math.round(Number(amountMl));
    if (!Number.isFinite(parsedMl) || parsedMl < 1 || parsedMl > MAX_SINGLE_HYDRATION_ML) {
      toast.error(`Ingresá una cantidad entre 1 y ${MAX_SINGLE_HYDRATION_ML} ml`);
      return;
    }

    const safeTime = /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : getCurrentHHMM();
    const localDt = new Date(`${selectedDate}T${safeTime}:00`);
    const loggedAt = Number.isNaN(localDt.getTime())
      ? new Date().toISOString()
      : localDt.toISOString();

    try {
      setSaving(true);
      const res = await hydrationService.log({
        date: selectedDate,
        amountMl: parsedMl,
        drinkType,
        loggedAt,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      onSummaryChange(res.summary);
      setNotes('');
      toast.success(`Registrados ${parsedMl} ml (${safeTime})`);
    } catch (error: any) {
      if (error?.code === 'PLAN_FEATURE_REQUIRED') {
        onClose();
        openUpgrade(error.message);
      } else {
        toast.error(error?.message || 'No se pudo guardar el registro');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setDeletingId(id);
      const res = await hydrationService.remove(id);
      onSummaryChange(res.summary);
      toast.success('Registro eliminado');
    } catch (error: any) {
      if (error?.code === 'PLAN_FEATURE_REQUIRED') {
        onClose();
        openUpgrade(error.message);
      } else {
        toast.error(error?.message || 'No se pudo eliminar');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveGoal = async () => {
    const parsedGoal = Math.round(Number(goalMlInput));
    if (
      !Number.isFinite(parsedGoal) ||
      parsedGoal < MIN_WATER_GOAL_ML ||
      parsedGoal > MAX_WATER_GOAL_ML
    ) {
      toast.error(`La meta debe estar entre ${MIN_WATER_GOAL_ML} y ${MAX_WATER_GOAL_ML} ml`);
      return;
    }

    try {
      setSavingGoal(true);
      const res = await hydrationService.updateGoal(parsedGoal);
      if (summary) {
        const progressPct =
          res.dailyWaterGoalMl > 0
            ? Math.min(100, Math.round((summary.totalMl / res.dailyWaterGoalMl) * 100))
            : 0;
        onSummaryChange({
          ...summary,
          goalMl: res.dailyWaterGoalMl,
          progressPct,
        });
      }
      toast.success(`Meta diaria actualizada a ${formatHydrationVolume(res.dailyWaterGoalMl)}`);
    } catch (error: any) {
      if (error?.code === 'PLAN_FEATURE_REQUIRED') {
        onClose();
        openUpgrade(error.message);
      } else {
        toast.error(error?.message || 'No se pudo actualizar la meta');
      }
    } finally {
      setSavingGoal(false);
    }
  };

  const entries = summary?.entries ?? [];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Hidratación detallada"
      description="Registrá cada toma con horario exacto y tipo de bebida."
    >
      <div className="space-y-5">
        {/* Form */}
        <form onSubmit={handleAdd} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {HYDRATION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setAmountMl(String(preset.amountMl));
                  setDrinkType(preset.drinkType);
                }}
                className="min-h-[34px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-fill)]"
              >
                {preset.label} ({preset.amountMl}ml)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Cantidad (ml)
              </span>
              <input
                type="number"
                min={1}
                max={MAX_SINGLE_HYDRATION_ML}
                value={amountMl}
                onChange={(e) => setAmountMl(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface-card)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                required
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Horario
              </span>
              <input
                type="time"
                value={timeHHMM}
                onChange={(e) => setTimeHHMM(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface-card)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Tipo de bebida
              </span>
              <select
                value={drinkType}
                onChange={(e) => setDrinkType(e.target.value as HydrationDrinkType)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface-card)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
              >
                {HYDRATION_DRINK_TYPES.map((typeKey) => (
                  <option key={typeKey} value={typeKey}>
                    {DRINK_TYPE_META[typeKey].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Nota (opcional)
              </span>
              <input
                type="text"
                maxLength={160}
                placeholder="Ej. post-entreno"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface-card)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-fill)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] transition-opacity disabled:opacity-60"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{saving ? 'Guardando...' : 'Registrar toma'}</span>
          </button>
        </form>

        {/* Daily goal editor */}
        <div className="flex items-end gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
              Meta diaria de líquidos (ml)
            </span>
            <input
              type="number"
              min={MIN_WATER_GOAL_ML}
              max={MAX_WATER_GOAL_ML}
              step={100}
              value={goalMlInput}
              onChange={(e) => setGoalMlInput(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface-inset)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
          </label>
          <button
            type="button"
            disabled={savingGoal}
            onClick={handleSaveGoal}
            className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
          >
            {savingGoal ? '...' : 'Guardar meta'}
          </button>
        </div>

        {/* Chronological timeline */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Historial del día ({entries.length})
            </h4>
            <span className="text-xs font-semibold text-sky-400">
              Total: {formatHydrationVolume(summary?.totalMl ?? 0)}
            </span>
          </div>

          {entries.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
              No hay registros para este día.
            </p>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {entries.map((entry) => {
                const meta = getDrinkTypeMeta(entry.drinkType);
                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                        <Droplet size={15} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {entry.amountMl} ml
                          </span>
                          <span className="text-xs text-[var(--text-secondary)]">
                            {meta.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <Clock size={11} aria-hidden="true" />
                          <span>{formatTimeHHMM(entry.loggedAt)}</span>
                          {entry.notes ? <span>· {entry.notes}</span> : null}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={deletingId === entry.id}
                      onClick={() => handleDelete(entry.id)}
                      aria-label={`Eliminar registro de ${entry.amountMl} ml`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
