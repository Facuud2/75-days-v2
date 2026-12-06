'use client';

import { createElement } from 'react';
import {
  Activity,
  Award,
  CalendarCheck,
  Clock,
  Compass,
  Crown,
  Droplet,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Medal,
  Scale,
  Sparkles,
  Star,
  Target,
  Timer,
  Trophy,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';

const byTitle: Record<string, LucideIcon> = {
  'primer paso': Footprints,
  constancia: Flame,
  'pulso firme': Flame,
  inquebrantable: Flame,
  'ritmo sostenido': CalendarCheck,
  disciplina: Target,
  'disciplina 75': Trophy,
  'veterano hard': Crown,
  'primera sesión': Dumbbell,
  'en movimiento': Dumbbell,
  'atleta 75': Dumbbell,
  'mil minutos': Timer,
  híbrido: Compass,
  sincronizado: Activity,
  'fuerza de voluntad': Scale,
  'paso constante': Footprints,
  'caminante 50k': Footprints,
  'primer ayuno': Clock,
  'mente clara': Clock,
  'hidratación real': Droplet,
  'nutrición consciente': Utensils,
  aventurero: Compass,
  explorador: Medal,
  'en equipo': Users,
  'primer podio': Award,
  'capitán de squad': Trophy,
  transformación: Sparkles,
};

const byId: Record<string, LucideIcon> = {
  '1': Footprints,
  '2': Flame,
  '3': Target,
  '4': Scale,
  '5': Compass,
  '6': Sparkles,
};

export type AchievementCategory = 'constancia' | 'salud' | 'retos';

const categoryByTitle: Record<string, AchievementCategory> = {
  'primer paso': 'retos',
  constancia: 'constancia',
  'pulso firme': 'constancia',
  inquebrantable: 'constancia',
  'ritmo sostenido': 'constancia',
  disciplina: 'retos',
  'disciplina 75': 'retos',
  'veterano hard': 'retos',
  'primera sesión': 'salud',
  'en movimiento': 'salud',
  'atleta 75': 'salud',
  'mil minutos': 'salud',
  híbrido: 'salud',
  sincronizado: 'salud',
  'fuerza de voluntad': 'salud',
  'paso constante': 'salud',
  'caminante 50k': 'salud',
  'primer ayuno': 'salud',
  'mente clara': 'salud',
  'hidratación real': 'salud',
  'nutrición consciente': 'salud',
  aventurero: 'retos',
  explorador: 'retos',
  'en equipo': 'constancia',
  'primer podio': 'constancia',
  'capitán de squad': 'constancia',
  transformación: 'salud',
};

const categoryById: Record<string, AchievementCategory> = {
  '1': 'retos',
  '2': 'constancia',
  '3': 'retos',
  '4': 'salud',
  '5': 'retos',
  '6': 'salud',
};

export function getAchievementIcon(id: string, title: string): LucideIcon {
  const normalizedTitle = (title || '').trim().toLowerCase();
  return byTitle[normalizedTitle] || byId[id] || Award;
}

export function getAchievementCategory(id: string, title: string): AchievementCategory {
  const normalizedTitle = (title || '').trim().toLowerCase();
  return categoryByTitle[normalizedTitle] || categoryById[id] || 'retos';
}

interface AchievementIconProps {
  id: string;
  title: string;
  unlocked: boolean;
  size?: number;
  className?: string;
}

export default function AchievementIcon({ id, title, unlocked, size = 20, className = '' }: AchievementIconProps) {
  const Icon = getAchievementIcon(id, title);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl ${className}`}
      style={{
        width: size + 20,
        height: size + 20,
        backgroundColor: 'var(--surface-inset)',
        border: '1px solid var(--border-subtle)',
        color: unlocked ? 'var(--accent-text)' : 'var(--text-muted)',
      }}
      aria-hidden="true"
    >
      {createElement(Icon, { size, strokeWidth: 1.5 })}
    </span>
  );
}

export { Award, CalendarCheck, Dumbbell, HeartPulse, Medal, Star, Trophy };
