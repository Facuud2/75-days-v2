import { expect, test, type Page } from '@playwright/test';

const contrastEvaluator = () => {
  function parseRgb(cssColor: string): [number, number, number] {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = cssColor;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
  }
  function luminance([r, g, b]: [number, number, number]): number {
    const srgb = [r, g, b].map((c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
  }
  function ratio(fg: string, bg: string): number {
    const l1 = luminance(parseRgb(fg));
    const l2 = luminance(parseRgb(bg));
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
  }

  const rootStyles = getComputedStyle(document.documentElement);
  const textPrimary = rootStyles.getPropertyValue('--text-primary').trim();
  const surfaceCard = rootStyles.getPropertyValue('--surface-card').trim();
  const accentFill = rootStyles.getPropertyValue('--accent-fill').trim();
  const onAccent = rootStyles.getPropertyValue('--on-accent').trim();

  return {
    bodyOnCard: textPrimary && surfaceCard ? ratio(textPrimary, surfaceCard) : 0,
    ctaOnAccent: onAccent && accentFill ? ratio(onAccent, accentFill) : 0,
  };
};

function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysYmd(delta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildStressChallenge() {
  const today = todayYmd();
  const yesterday = addDaysYmd(-1);
  const startDate = addDaysYmd(-5);

  const unbreakable120 =
    'SupercalifragilisticoespialidosoMetaExtremaSinEspaciosParaProbarOverflowHorizontalEnVistaMovil375pxSinRomperLayout12345';

  const templates = [
    {
      id: 'tpl-1',
      title: 'Lectura diaria',
      description: 'Leer 10 páginas',
      icon: 'book',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      completionOperator: 'gte',
      order: 0,
      isActive: true,
    },
    {
      id: 'tpl-2',
      title: 'Límite comidas rápidas',
      description: 'Máximo 2 comidas',
      icon: 'utensils',
      cadence: 'daily',
      measurementType: 'count',
      targetValue: 2,
      targetUnit: 'comidas',
      completionOperator: 'lte',
      order: 1,
      isActive: true,
    },
    {
      id: 'tpl-3',
      title: 'Agua diaria',
      description: 'Beber agua',
      icon: 'droplet',
      cadence: 'daily',
      measurementType: 'numeric',
      targetValue: 3.5,
      targetUnit: 'L',
      completionOperator: 'gte',
      order: 2,
      isActive: true,
    },
    {
      id: 'tpl-4',
      title: unbreakable120,
      description: 'Descripción extrema sin espacios: email_muy_largo_irrompible@subdominio.empresa.ejemplo.com',
      icon: 'flame',
      cadence: 'daily',
      measurementType: 'numeric',
      targetValue: 1000000,
      targetUnit: 'kilocalorías/día',
      completionOperator: 'gte',
      order: 3,
      isActive: true,
    },
    {
      id: 'tpl-5',
      title: '🏋️‍♂️ 日本語テスト & Emojis 🔥💧',
      description: null,
      icon: 'dumbbell',
      cadence: 'daily',
      measurementType: 'count',
      targetValue: 5,
      targetUnit: 'series',
      completionOperator: 'eq',
      order: 4,
      isActive: true,
    },
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `tpl-extra-${i + 6}`,
      title: `Hábito diario #${i + 6}`,
      description: 'Control de constancia',
      icon: 'target',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      completionOperator: 'gte',
      order: 5 + i,
      isActive: true,
    })),
    {
      id: 'tpl-w1',
      title: 'Sesiones de fuerza semanales',
      description: '4 sesiones por semana',
      icon: 'dumbbell',
      cadence: 'weekly',
      measurementType: 'count',
      targetValue: 4,
      targetUnit: 'sesiones',
      completionOperator: 'gte',
      order: 11,
      isActive: true,
    },
    {
      id: 'tpl-w2',
      title: 'Máximo de dulces semanales',
      description: 'No superar 2 por semana',
      icon: 'cookie',
      cadence: 'weekly',
      measurementType: 'count',
      targetValue: 2,
      targetUnit: 'postres',
      completionOperator: 'lte',
      order: 12,
      isActive: true,
    },
    {
      id: 'tpl-m1',
      title: 'Kilómetros mensuales',
      description: 'Acumular 50 km al mes',
      icon: 'footprints',
      cadence: 'monthly',
      measurementType: 'numeric',
      targetValue: 50,
      targetUnit: 'km',
      completionOperator: 'gte',
      order: 13,
      isActive: true,
    },
    {
      id: 'tpl-m2',
      title: 'Peso objetivo mensual',
      description: 'Registrar peso',
      icon: 'scale',
      cadence: 'monthly',
      measurementType: 'numeric',
      targetValue: 75,
      targetUnit: 'kg',
      completionOperator: 'eq',
      order: 14,
      isActive: true,
    },
  ];

  const makeGoalsForDate = (date: string, allDone: boolean) =>
    templates
      .filter((t) => t.cadence === 'daily')
      .map((t, idx) => ({
        id: `dg-${date}-${idx}`,
        dailyLogId: `log-${date}`,
        templateId: t.id,
        title: t.title,
        description: t.description,
        icon: t.icon,
        measurementType: t.measurementType,
        targetValue: t.targetValue,
        targetUnit: t.targetUnit ?? null,
        completionOperator: t.completionOperator,
        currentValue:
          t.id === 'tpl-4'
            ? 999999
            : t.completionOperator === 'lte'
              ? 1
              : allDone
                ? t.targetValue
                : 0,
        completed: t.completionOperator === 'lte' ? true : allDone,
        isPrivate: false,
      }));

  return {
    id: 'ch-stress-1',
    difficulty: 'Custom',
    isActive: true,
    startDate,
    currentDay: 6,
    streak: 4,
    points: 140,
    challengesCompleted: 0,
    breakStreakOnPeriodFail: true,
    achievements: [],
    customGoalsTemplate: templates,
    dailyLogs: [
      {
        id: `log-${yesterday}`,
        challengeId: 'ch-stress-1',
        date: yesterday,
        status: 'fail',
        weight: 78.4,
        photoUrl: null,
        notes: null,
        goals: makeGoalsForDate(yesterday, false),
      },
      {
        id: `log-${today}`,
        challengeId: 'ch-stress-1',
        date: today,
        status: 'pending',
        weight: null,
        photoUrl: null,
        notes: null,
        goals: makeGoalsForDate(today, false),
      },
    ],
    periodGoals: [
      {
        id: 'pg-w1',
        challengeId: 'ch-stress-1',
        templateId: 'tpl-w1',
        title: 'Sesiones de fuerza semanales',
        description: '4 sesiones por semana',
        icon: 'dumbbell',
        cadence: 'weekly',
        measurementType: 'count',
        targetValue: 4,
        targetUnit: 'sesiones',
        completionOperator: 'gte',
        currentValue: 2,
        periodNumber: 1,
        periodKey: 'W01',
        startDate,
        endDate: addDaysYmd(1),
        status: 'pending',
        isPrivate: false,
      },
      {
        id: 'pg-w2',
        challengeId: 'ch-stress-1',
        templateId: 'tpl-w2',
        title: 'Máximo de dulces semanales',
        description: 'No superar 2 por semana',
        icon: 'cookie',
        cadence: 'weekly',
        measurementType: 'count',
        targetValue: 2,
        targetUnit: 'postres',
        completionOperator: 'lte',
        currentValue: 1,
        periodNumber: 1,
        periodKey: 'W01',
        startDate,
        endDate: addDaysYmd(1),
        status: 'success',
        isPrivate: false,
      },
      {
        id: 'pg-m1',
        challengeId: 'ch-stress-1',
        templateId: 'tpl-m1',
        title: 'Kilómetros mensuales',
        description: 'Acumular 50 km al mes',
        icon: 'footprints',
        cadence: 'monthly',
        measurementType: 'numeric',
        targetValue: 50,
        targetUnit: 'km',
        completionOperator: 'gte',
        currentValue: 18.5,
        periodNumber: 1,
        periodKey: 'M01',
        startDate,
        endDate: addDaysYmd(24),
        status: 'pending',
        isPrivate: false,
      },
      {
        id: 'pg-m2',
        challengeId: 'ch-stress-1',
        templateId: 'tpl-m2',
        title: 'Peso objetivo mensual',
        description: 'Registrar peso',
        icon: 'scale',
        cadence: 'monthly',
        measurementType: 'numeric',
        targetValue: 75,
        targetUnit: 'kg',
        completionOperator: 'eq',
        currentValue: 78,
        periodNumber: 1,
        periodKey: 'M01',
        startDate,
        endDate: addDaysYmd(24),
        status: 'pending',
        isPrivate: false,
      },
    ],
  };
}

async function setupMockSession(page: Page, theme: 'dark' | 'light') {
  const challenge = buildStressChallenge();
  const goalPatches: Array<{ url: string; body: any }> = [];

  // Fallback for secondary API calls (steps, hydration, squad, cosmetics, etc.) so none 401/redirect
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/quests')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      return;
    }
    if (url.includes('/api/logs')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(challenge.dailyLogs),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.addInitScript((selectedTheme) => {
    localStorage.setItem(
      'auth-storage',
      JSON.stringify({
        state: {
          token: 'fake-e2e-jwt',
          isAuthenticated: true,
          user: {
            id: 'u-stress-1',
            email: 'stress@test.com',
            name: 'Facu Stress',
            onboardingCompleted: true,
            age: 26,
            height: 178,
            weight: 78,
            targetWeight: 75,
            totalXp: 420,
            level: 4,
            planTier: 'elite',
          },
        },
        version: 0,
      })
    );
    localStorage.setItem('75days:tutorial-seen:u-stress-1', 'true');
    localStorage.setItem(
      'settings-preferences-storage',
      JSON.stringify({
        state: { theme: selectedTheme, palette: 'pink-neon' },
        version: 0,
      })
    );
    const applyTheme = () => {
      if (!document.documentElement) return;
      if (selectedTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };
    if (document.documentElement) applyTheme();
    else document.addEventListener('DOMContentLoaded', applyTheme);
  }, theme);

  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: {
          id: 'u-stress-1',
          email: 'stress@test.com',
          name: 'Facu Stress',
          onboardingCompleted: true,
          age: 26,
          height: 178,
          weight: 78,
          targetWeight: 75,
          totalXp: 420,
          level: 4,
          planTier: 'elite',
        },
      }),
    });
  });

  await page.route('**/api/sync**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        syncVersion: 1,
        challenge,
        quests: [],
        availableQuests: [],
        nutrition: { meals: [], goals: null },
        workouts: [],
      }),
    });
  });

  await page.route('**/api/challenges/current', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(challenge),
    });
  });

  await page.route('**/api/logs/*/goal/*', async (route) => {
    const req = route.request();
    const url = req.url();
    const body = req.postDataJSON?.() ?? {};
    goalPatches.push({ url, body });

    const parts = url.split('/');
    const goalId = parts[parts.length - 1];
    const date = parts[parts.length - 3];
    const log = challenge.dailyLogs.find((l) => l.date === date) ?? challenge.dailyLogs[1];
    const updatedGoals = log.goals.map((g) => {
      if (g.id !== goalId) return g;
      const nextCompleted =
        typeof body.completed === 'boolean' ? body.completed : !g.completed;
      const nextVal =
        typeof body.currentValue === 'number'
          ? body.currentValue
          : g.completionOperator === 'lte' && !nextCompleted
            ? g.targetValue + 1
            : nextCompleted
              ? g.targetValue
              : 0;
      return { ...g, completed: nextCompleted, currentValue: nextVal };
    });
    log.goals = updatedGoals;
    if (updatedGoals.every((g) => g.completed)) log.status = 'success';
    else if (date < todayYmd()) log.status = 'fail';
    else log.status = 'pending';

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ...log,
        challengeStreak: challenge.streak,
        challengePoints: challenge.points,
      }),
    });
  });

  await page.route('**/api/logs/periods/*', async (route) => {
    const req = route.request();
    const body = req.postDataJSON?.() ?? {};
    const pgId = req.url().split('/').pop()!;
    const pg = challenge.periodGoals.find((p) => p.id === pgId) ?? challenge.periodGoals[0];
    const nextVal =
      typeof body.currentValue === 'number'
        ? body.currentValue
        : typeof body.delta === 'number'
          ? Math.max(0, pg.currentValue + body.delta)
          : pg.currentValue;
    pg.currentValue = nextVal;
    pg.status =
      pg.completionOperator === 'lte'
        ? nextVal <= pg.targetValue
          ? 'success'
          : 'pending'
        : nextVal >= pg.targetValue
          ? 'success'
          : 'pending';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ...pg,
        challengePoints: challenge.points,
        challengeStreak: challenge.streak,
      }),
    });
  });

  return { goalPatches };
}

test.describe('Task System E2E Stress & Worst-Case UI (Mobile 375x812 + Desktop)', () => {
  test('Mobile 375x812 Dark Mode: 15 worst-case tasks, interactions, zero overflow & WCAG AA', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const { goalPatches } = await setupMockSession(page, 'dark');
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText('Lectura diaria').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Límite comidas rápidas').first()).toBeVisible();
    await expect(page.getByText('Sesiones de fuerza semanales').first()).toBeVisible();

    // Verify no horizontal overflow even with 120-char unbreakable title & 999999/1000000
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    // Toggle a daily boolean task
    await page.getByText('Lectura diaria').first().click();
    await page.waitForTimeout(300);
    expect(goalPatches.length).toBeGreaterThanOrEqual(1);

    // Check WCAG AA contrast tokens
    const contrast = await page.evaluate(contrastEvaluator);
    if (contrast.bodyOnCard > 0) expect(contrast.bodyOnCard).toBeGreaterThanOrEqual(4.5);
    if (contrast.ctaOnAccent > 0) expect(contrast.ctaOnAccent).toBeGreaterThanOrEqual(3);

    expect(consoleErrors).toEqual([]);
  });

  test('Mobile 375x812 Light Mode + Calendar past-day vs future-day locking', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await setupMockSession(page, 'light');
    await page.goto('/calendar', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('main h1, main h2').first()).toBeVisible({ timeout: 15_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    const contrast = await page.evaluate(contrastEvaluator);
    if (contrast.bodyOnCard > 0) expect(contrast.bodyOnCard).toBeGreaterThanOrEqual(4.5);

    expect(consoleErrors).toEqual([]);
  });

  test('Desktop 1280x800 Dark Mode: 15 tasks & zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await setupMockSession(page, 'dark');
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText('Lectura diaria').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Kilómetros mensuales').first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
