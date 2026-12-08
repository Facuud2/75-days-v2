'use client';

import SquadSheet from './SquadSheet';

interface ScoringHelpSheetProps {
  onClose: () => void;
}

const ITEMS = [
  {
    title: 'Reto · 0 a 100 pts',
    body: 'Porcentaje de metas diarias cumplidas, justo entre dificultad Soft y Hard.',
  },
  {
    title: 'Día perfecto · +15 pts',
    body: 'Bonus al completar el 100% de tus metas del día.',
  },
  {
    title: 'Misiones · +10 pts c/u',
    body: 'Hasta +20 pts por día por misiones secundarias, personales o de grupo.',
  },
];

export default function ScoringHelpSheet({ onClose }: ScoringHelpSheetProps) {
  return (
    <SquadSheet title="¿Cómo se puntúa?" titleId="squad-scoring-title" onClose={onClose}>
      <p className="pb-1 text-sm text-[var(--text-muted)]">
        El marcador del día combina tus metas diarias con los bonus.
      </p>
      <ul className="divide-y divide-[var(--divider)]">
        {ITEMS.map((item) => (
          <li key={item.title} className="py-3">
            <p className="text-sm font-bold text-[var(--text-primary)]">{item.title}</p>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">{item.body}</p>
          </li>
        ))}
      </ul>
    </SquadSheet>
  );
}
