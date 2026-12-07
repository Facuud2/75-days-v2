'use client';

import React from 'react';
import { Award, Bell, Calendar, Flame } from 'lucide-react';
import { NotificationKey, useSettingsStore } from '@/store/useSettingsStore';
import { IOSSwitch } from '../IOSSwitch';
import { SettingsGroup } from '../SettingsGroup';

const NOTIFICATION_ITEMS: {
  key: NotificationKey;
  label: string;
  desc: string;
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
}[] = [
  {
    key: 'daily',
    label: 'Recordatorio diario',
    desc: 'Recibí un aviso cada día para completar tus tareas',
    icon: Bell,
    iconBg: 'bg-sky-500/15',
    iconColor: 'text-[var(--status-info)]',
  },
  {
    key: 'streak',
    label: 'Racha en peligro',
    desc: 'Alerta cuando tu racha esté por romperse',
    icon: Flame,
    iconBg: 'bg-rose-500/15',
    iconColor: 'text-[var(--accent-text)]',
  },
  {
    key: 'achievements',
    label: 'Nuevos logros',
    desc: 'Enterate primero cuando desbloqueás un logro',
    icon: Award,
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-[var(--status-warning)]',
  },
  {
    key: 'weekly',
    label: 'Resumen semanal',
    desc: 'Un recap de tu progreso cada domingo',
    icon: Calendar,
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-[var(--status-success)]',
  },
];

export function NotificationsSection() {
  const { notifications, setNotification } = useSettingsStore();

  return (
    <SettingsGroup
      title="Notificaciones"
      footer="Tus preferencias de alertas se guardan automáticamente en este dispositivo."
    >
      {NOTIFICATION_ITEMS.map((item) => {
        const Icon = item.icon;
        const checked = notifications[item.key];
        return (
          <div
            key={item.key}
            className="flex min-h-[52px] w-full items-center justify-between px-4 py-2.5"
          >
            <button
              type="button"
              onClick={() => setNotification(item.key, !checked)}
              className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] ${item.iconBg}`}
                aria-hidden="true"
              >
                <Icon className={`h-4 w-4 ${item.iconColor}`} strokeWidth={2.1} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 min-[380px]:truncate text-[15px] font-medium leading-snug text-[var(--text-primary)]">
                  {item.label}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-[var(--text-muted)]">
                  {item.desc}
                </p>
              </div>
            </button>
            <div className="flex shrink-0 items-center pl-3">
              <IOSSwitch
                checked={checked}
                onCheckedChange={(next) => setNotification(item.key, next)}
                ariaLabel={item.label}
              />
            </div>
          </div>
        );
      })}
    </SettingsGroup>
  );
}
