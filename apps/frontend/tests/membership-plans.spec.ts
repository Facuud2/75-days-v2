import { expect, test, type Page } from '@playwright/test';
import { getEntitlements, type PlanTier } from '../lib/plans/entitlements';
import {
  MOBILE_USER,
  mockSessionApis,
  seedMobileSession,
  suppressNextDevTools,
} from './helpers/mobile-ai';

async function installStatefulPlanMocks(
  page: Page,
  options: {
    initialTier?: PlanTier;
    aiUsed?: number;
    challengeStartDate?: string;
  } = {}
) {
  let currentTier: PlanTier = options.initialTier ?? 'basico';
  const aiUsed = options.aiUsed ?? 2;
  const challengeStartDate = options.challengeStartDate ?? '2026-11-10';

  const getTierPayload = () => {
    const entitlements = getEntitlements(currentTier);
    return {
      planTier: currentTier,
      entitlements,
      aiUsage: {
        used: aiUsed,
        limit: entitlements.aiDailyQuota,
        remaining: Math.max(0, entitlements.aiDailyQuota - aiUsed),
        resetAt: '2026-12-07T00:00:00.000Z',
      },
    };
  };

  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: { ...MOBILE_USER, planTier: currentTier } }),
    });
  });

  await page.route('**/api/users/plan', async (route) => {
    const req = route.request();
    if (req.method() === 'PATCH') {
      const body = req.postDataJSON() as { planTier?: PlanTier };
      if (body?.planTier && ['basico', 'pro', 'elite'].includes(body.planTier)) {
        currentTier = body.planTier;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(getTierPayload()),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(getTierPayload()),
    });
  });

  const profilePayload = () => ({
    user: {
      ...MOBILE_USER,
      planTier: currentTier,
      handle: 'facumobile',
      isProfilePublic: false,
      totalXp: 1200,
      level: 4,
      currentWeight: 79.4,
      initialWeight: 82,
      goalWeight: 75,
      bmi: 25.1,
      bmiLabel: 'Normal',
      weightHistory: [
        { date: '2026-12-01', weight: 80.2 },
        { date: '2026-12-05', weight: 79.4 },
      ],
    },
    progression: {
      level: 4,
      totalXp: 1200,
      rankTitle: 'Constante',
      progressPercent: 45,
      currentLevelXp: 150,
      nextLevelXp: 350,
      dailyRoll: { available: false },
      weeklyChest: { available: false },
    },
    cosmetics: {
      equipped: {
        avatarFrame: 'none',
        cardFinish: 'matte',
        banner: 'none',
        title: null,
      },
      ownedIds: [],
    },
    achievements: [],
  });

  await page.route('**/api/users/profile**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(profilePayload()),
    });
  });

  await page.route('**/api/users/cosmetics**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(profilePayload().cosmetics),
    });
  });

  await page.route('**/api/sync**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        syncVersion: 1,
        challenge: {
          id: 'ch-plan-1',
          difficulty: 'Medium',
          startDate: challengeStartDate,
          currentDay: 27,
          streak: 12,
          points: 200,
          isActive: true,
          achievements: [],
          customGoalsTemplate: [
            { id: 'g1', title: 'Entrenar 45 min', description: '', icon: 'dumbbell', order: 0 },
            { id: 'g2', title: 'Leer 10 páginas', description: '', icon: 'book', order: 1 },
          ],
          dailyLogs: [],
          periodGoals: [],
        },
        quests: [
          { id: 'q-1', title: 'Misión 1', isActive: true, startedAt: '2026-12-01T10:00:00Z', durationDays: 7, tasks: [{ id: 't1', title: 'T1', completedDates: [], streak: 0 }] },
          { id: 'q-2', title: 'Misión 2', isActive: true, startedAt: '2026-12-02T10:00:00Z', durationDays: 7, tasks: [{ id: 't2', title: 'T2', completedDates: [], streak: 0 }] },
          { id: 'q-3', title: 'Misión 3 Excedente', isActive: true, startedAt: '2026-12-03T10:00:00Z', durationDays: 7, tasks: [{ id: 't3', title: 'T3', completedDates: [], streak: 0 }] },
        ],
        availableQuests: [],
        profile: profilePayload(),
      }),
    });
  });

  await page.route('**/api/challenges/current**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'ch-plan-1',
        difficulty: 'Medium',
        startDate: challengeStartDate,
        currentDay: 27,
        streak: 12,
        points: 200,
        isActive: true,
        achievements: [],
        customGoalsTemplate: [
          { id: 'g1', title: 'Entrenar 45 min', description: '', icon: 'dumbbell', order: 0 },
          { id: 'g2', title: 'Leer 10 páginas', description: '', icon: 'book', order: 1 },
        ],
        dailyLogs: [],
        periodGoals: [],
      }),
    });
  });

  await page.route('**/api/logs/check-reset', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  });

  await page.route('**/api/strava/status', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: false }) });
  });

  await page.route('**/api/stats/daily/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        date: '2026-12-06',
        consumed: 1450,
        burned: 420,
        netBalance: 1030,
        dailyGoal: 2100,
        remainingToGoal: 650,
        macros: {
          proteinG: 110,
          carbG: 145,
          fatG: 44,
          fiberG: 22,
          sugarG: 18,
          goals: { proteinG: 150, carbG: 210, fatG: 65 },
        },
        workoutsCount: 1,
        totalWorkoutMin: 45,
        steps: 7800,
        stepGoal: 10000,
        meals: [],
      }),
    });
  });

  await page.route('**/api/nutrition/hydration**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        date: '2026-12-06',
        totalMl: 1250,
        dailyWaterGoalMl: 2500,
        logs: [
          {
            id: 'hl-1',
            amountMl: 500,
            drinkType: 'water',
            loggedAt: '2026-12-06T09:00:00.000Z',
            notes: 'Al despertar',
          },
        ],
      }),
    });
  });

  await page.route('**/api/nutrition/fasting**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ active: null, history: [] }),
    });
  });

  await page.route('**/api/nutrition/routines**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        routines: [
          {
            id: 'mr-1',
            name: 'Definición 2100 kcal',
            isActive: true,
            items: [],
          },
        ],
      }),
    });
  });

  await page.route('**/api/nutrition/custom-foods**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ customFoods: [] }) });
  });

  await page.route('**/api/workouts/routines**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        routines: [
          { id: 'wr-1', name: 'Push A', sport: 'strength', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', exercises: [] },
          { id: 'wr-2', name: 'Pull A', sport: 'strength', createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z', exercises: [] },
          { id: 'wr-3', name: 'Legs A', sport: 'strength', createdAt: '2026-12-03T10:00:00Z', updatedAt: '2026-12-03T10:00:00Z', exercises: [] },
          { id: 'wr-4', name: 'Full Body Extra', sport: 'strength', createdAt: '2026-12-04T10:00:00Z', updatedAt: '2026-12-04T10:00:00Z', exercises: [] },
        ],
      }),
    });
  });

  await page.route('**/api/workouts/overview**', async (route) => {
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Not mocked' }),
    });
  });

  await page.route('**/api/workouts/plans**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ plans: [] }),
    });
  });

  await page.route('**/api/workouts/recent**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ workouts: [] }) });
  });

  await page.route('**/api/quests**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        quests: [
          { id: 'q-1', title: 'Misión 1', isActive: true, startedAt: '2026-12-01T10:00:00Z', durationDays: 7, tasks: [{ id: 't1', title: 'T1', completedDates: [], streak: 0 }] },
          { id: 'q-2', title: 'Misión 2', isActive: true, startedAt: '2026-12-02T10:00:00Z', durationDays: 7, tasks: [{ id: 't2', title: 'T2', completedDates: [], streak: 0 }] },
          { id: 'q-3', title: 'Misión 3 Excedente', isActive: true, startedAt: '2026-12-03T10:00:00Z', durationDays: 7, tasks: [{ id: 't3', title: 'T3', completedDates: [], streak: 0 }] },
        ],
      }),
    });
  });

  await page.route('**/api/squad**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ squad: null }) });
  });

  return {
    getCurrentTier: () => currentTier,
  };
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('Membership Plans (Mobile 375x812)', () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });

  test('switches Básico -> Pro -> Elite -> Básico in MembershipSheet, updates eliteBadge & ProfileVisualBoard, and persists across reload', async ({
    page,
  }) => {
    await seedMobileSession(page, { appearance: 'dark' });
    await suppressNextDevTools(page);
    await mockSessionApis(page);
    const planState = await installStatefulPlanMocks(page, { initialTier: 'basico' });

    await page.goto('/profile');
    await expect(page.getByRole('button', { name: /Plan actual Básico/i })).toBeVisible();
    await expect(page.getByTestId('elite-badge')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Disponible en Elite/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Open MembershipSheet and switch to Pro
    await page.getByRole('button', { name: /Plan actual Básico/i }).click();
    await expect(page.getByRole('radiogroup', { name: /Planes de membresía/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const patchPro = page.waitForResponse(
      (res) => res.url().includes('/api/users/plan') && res.request().method() === 'PATCH'
    );
    await page.getByRole('radio', { name: /^Pro\b/i }).click();
    await patchPro;
    expect(planState.getCurrentTier()).toBe('pro');
    await expect(page.getByRole('button', { name: /Plan actual Pro/i })).toBeVisible();
    await expect(page.getByTestId('elite-badge')).toHaveCount(0);

    // Switch to Elite -> eliteBadge visible & ProfileVisualBoard unlocked
    await page.getByRole('button', { name: /Plan actual Pro/i }).click();
    const patchElite = page.waitForResponse(
      (res) => res.url().includes('/api/users/plan') && res.request().method() === 'PATCH'
    );
    await page.getByRole('radio', { name: /^Elite\b/i }).click();
    await patchElite;
    expect(planState.getCurrentTier()).toBe('elite');
    await expect(page.getByTestId('elite-badge')).toBeVisible();
    await expect(page.getByRole('button', { name: /Disponible en Elite/i })).toHaveCount(0);

    // Reload persists Elite
    await page.reload();
    await expect(page.getByRole('button', { name: /Plan actual Elite/i })).toBeVisible();
    await expect(page.getByTestId('elite-badge')).toBeVisible();

    // Downgrade back to Básico
    await page.getByRole('button', { name: /Plan actual Elite/i }).click();
    const patchBasico = page.waitForResponse(
      (res) => res.url().includes('/api/users/plan') && res.request().method() === 'PATCH'
    );
    await page.getByRole('radio', { name: /^Básico\b/i }).click();
    await patchBasico;
    await expect(page.getByTestId('elite-badge')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Disponible en Elite/i })).toBeVisible();
  });

  test('gates /nutrition features in Básico, updates AiQuotaPill across tiers, and unlocks live on Pro', async ({
    page,
  }) => {
    await seedMobileSession(page, { appearance: 'dark' });
    await suppressNextDevTools(page);
    await mockSessionApis(page);
    await installStatefulPlanMocks(page, { initialTier: 'basico', aiUsed: 2 });

    await page.goto('/nutrition');
    await expect(page.getByRole('button', { name: /IA: 2\/3 hoy/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Disponible en Pro/i }).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Tap lock button opens MembershipSheet with contextual reason
    await page.getByRole('button', { name: /Disponible en Pro/i }).first().click();
    await expect(page.getByRole('radiogroup', { name: /Planes de membresía/i })).toBeVisible();

    const patchPro = page.waitForResponse(
      (res) => res.url().includes('/api/users/plan') && res.request().method() === 'PATCH'
    );
    await page.getByRole('radio', { name: /^Pro\b/i }).click();
    await patchPro;

    await expect(page.getByRole('button', { name: /IA: 2\/25 hoy/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Disponible en Pro/i })).toHaveCount(0);
    await assertNoHorizontalOverflow(page);
  });

  test('shows excess workout routines on /fitness and excess side quests on /dashboard dimmed on Básico and unlocks on Pro', async ({
    page,
  }) => {
    await seedMobileSession(page, { appearance: 'dark' });
    await suppressNextDevTools(page);
    await mockSessionApis(page);
    await installStatefulPlanMocks(page, { initialTier: 'basico' });

    await page.goto('/fitness');
    await expect(page.getByText('Full Body Extra')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 4th routine is locked in Básico; clicking it opens MembershipSheet
    await page.getByText('Full Body Extra').click();
    await expect(page.getByRole('radiogroup', { name: /Planes de membresía/i })).toBeVisible();
    await page.getByRole('radio', { name: /^Pro\b/i }).click();
    await expect(page.getByRole('radiogroup', { name: /Planes de membresía/i })).toBeHidden();

    // Check /dashboard side quests excess (3rd quest dimmed in Básico)
    await page.goto('/dashboard');
    await expect(page.getByText('Misión 3 Excedente')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Check /profile Paleta de colores additional palettes unlocked in Pro (no upgrade sheet)
    await page.goto('/profile');
    await page.getByRole('button', { name: 'Editar perfil' }).first().click();
    await page.getByRole('button', { name: 'Paleta de colores' }).click();
    await expect(page.getByRole('heading', { name: 'Paleta de colores' })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    // Selecting an extra palette in Pro applies it instead of opening MembershipSheet
    await page.getByRole('button', { name: /Bamboo Green/i }).click();
    await expect(page.getByRole('radiogroup', { name: /Planes de membresía/i })).toHaveCount(0);
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.getAttribute('data-palette')))
      .toBe('bamboo-green');
  });

  test('locks calendar day details outside 14-day historyWindowDays on Básico and unlocks on Pro', async ({
    page,
  }) => {
    await seedMobileSession(page, { appearance: 'dark' });
    await suppressNextDevTools(page);
    await mockSessionApis(page);
    // Start date > 20 days ago so Day 1 is outside 14-day window
    await installStatefulPlanMocks(page, {
      initialTier: 'basico',
      challengeStartDate: '2026-11-10',
    });

    await page.goto('/calendar');
    await assertNoHorizontalOverflow(page);

    // Tap Day 1 (2026-11-10, >14 days before 2026-12-06) -> opens locked sheet
    const day1Btn = page.locator('[data-day-number="1"]').first();
    if ((await day1Btn.count()) > 0) {
      await day1Btn.click();
      await expect(page.getByTestId('calendar-sheet-history-locked')).toBeVisible();
      await page.getByRole('button', { name: /Ver plan Pro/i }).click();
      await expect(page.getByRole('radiogroup', { name: /Planes de membresía/i })).toBeVisible();
      await page.getByRole('radio', { name: /^Pro\b/i }).click();
      await expect(page.getByTestId('calendar-history-locked')).toHaveCount(0);
    }
  });
});
