'use client';

import { useEffect, useState } from 'react';

export default function HeaderCountdownTimer() {
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setHours(24, 0, 0, 0);
      const diff = tomorrow.getTime() - now.getTime();

      setTimeLeft({
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / 1000 / 60) % 60),
        seconds: Math.floor((diff / 1000) % 60),
      });
    };

    calculateTimeLeft();
    const timer = setInterval(calculateTimeLeft, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="hidden md:flex items-center gap-2 text-sm tabular-nums">
      <span className="app-header-timer inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1 text-[13px] font-semibold tracking-tight text-[var(--accent-text,var(--color-rose-500))]">
        {timeLeft.hours.toString().padStart(2, '0')}:
        {timeLeft.minutes.toString().padStart(2, '0')}:
        {timeLeft.seconds.toString().padStart(2, '0')}
      </span>
      <span className="app-header-muted text-xs font-medium text-[var(--text-muted)]">Hasta reset</span>
    </div>
  );
}
