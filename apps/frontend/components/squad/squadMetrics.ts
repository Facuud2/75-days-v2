import type { SquadMemberView } from '@/lib/api/squad';
import type { SquadMetric } from '@/lib/utils/squadScoring';

export function metricRawValue(member: SquadMemberView, metric: SquadMetric): number {
  if (metric === 'steps') return member.steps;
  if (metric === 'workout') return member.workoutMin;
  return member.score;
}

/** Splits the hero number from its unit so the 32px figure stays tabular. */
export function splitMetricValue(
  member: SquadMemberView,
  metric: SquadMetric
): { value: string; unit: string } {
  const value = metricRawValue(member, metric).toLocaleString('es-AR');
  const unit = metric === 'steps' ? 'pasos' : metric === 'workout' ? 'min' : 'pts';
  return { value, unit };
}

export function diffUnit(metric: SquadMetric): string {
  return metric === 'steps' ? 'pasos' : metric === 'workout' ? 'min' : 'pts';
}

/** Head-to-head share for the unified tug-of-war bar. */
export function tugShares(
  left: SquadMemberView | null,
  right: SquadMemberView | null,
  metric: SquadMetric
): { leftPct: number; rightPct: number } {
  const leftValue = left ? metricRawValue(left, metric) : 0;
  const rightValue = right ? metricRawValue(right, metric) : 0;
  const total = leftValue + rightValue;

  if (!right) return { leftPct: 100, rightPct: 0 };
  if (total <= 0) return { leftPct: 50, rightPct: 50 };

  const leftPct = Math.round((leftValue / total) * 100);
  return { leftPct, rightPct: 100 - leftPct };
}
