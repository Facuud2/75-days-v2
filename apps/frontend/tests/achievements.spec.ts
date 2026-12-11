import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ACHIEVEMENT_CATALOG } from '../lib/constants/achievementsCatalog';
import {
  MOBILE_USER,
  mockSessionApis,
  seedMobileSession,
  suppressNextDevTools,
} from './helpers/mobile-ai';

const UNLOCKED_CODES = new Set([
  'first_day',
  'streak_7',
  'workout_1',
  'fasting_1',
  'squad_member',
]);

function buildMockAchievements(overrides: Record<string, { progress?: number; unlocked?: boolean; unlockedAt?: string | null }> = {}) {
  const baseDates: Record<string, string> = {
    first_day: '2026-11-20T10:00:00.000Z',
    streak_7: '2026-11-28T10:00:00.000Z',
    workout_1: '2026-12-01T10:00:00.000Z',
    fasting_1: '2026-12-03T10:00:00.000Z',
    squad_member: '2026-12-05T10:00:00.000Z',
  };

  return ACHIEVEMENT_CATALOG.map((def) => {
    const custom = overrides[def.code];
    const unlocked = custom?.unlocked ?? UNLOCKED_CODES.has(def.code);
    const defaultProgress = unlocked
      ? def.total
      : def.code === 'streak_14'
        ? 13 // falta 1 día -> prueba singular
        : def.code === 'workout_10'
          ? 4
          : 0;
    const progress = custom?.progress ?? defaultProgress;
    return {
      id: `ach-${def.code}`,
      code: def.code,
      category: def.category,
      tier: def.tier,
      xpReward: def.xpReward,
      title: def.title,
      description: def.description,
      icon: def.icon,
      color: '',
      unit: def.unit,
      unlocked,
      unlockedAt: unlocked ? (custom?.unlockedAt ?? baseDates[def.code] ?? '2026-12-05T10:00:00.000Z') : null,
      progress,
      total: def.total,
      ...(def.rewardCosmetic ? { rewardCosmetic: def.rewardCosmetic } : {}),
    };
  });
}

async function seedAchievementNotifications(page: Page, enabled = true) {
  await page.addInitScript((isEnabled) => {
    localStorage.setItem(
      'settings-preferences-storage',
      JSON.stringify({
        state: {
          notifications: {
            daily: true,
            streak: true,
            achievements: isEnabled,
            weekly: false,
          },
          selectedPlan: 'basico',
          goalStepOverrides: {},
        },
        version: 0,
      })
    );
  }, enabled);
}

async function setupProfileMocks(
  page: Page,
  options: {
    initialPins?: string[];
    includeNewlyUnlocked?: boolean;
  } = {}
) {
  let pinnedCodes = [...(options.initialPins ?? [])];
  const equipRequests: Array<{ pinnedAchievementCodes?: string[] }> = [];
  const achievements = buildMockAchievements();
  const unlockedAchievements = achievements
    .filter((a) => a.unlocked)
    .map((a) => ({
      code: a.code,
      title: a.title,
      icon: a.icon,
      tier: a.tier,
      category: a.category,
    }));

  const buildCosmeticsPayload = () => ({
    cosmeticPoints: 250,
    totalXp: 450,
    level: 3,
    planTier: 'basico',
    ownedIds: [],
    unlockedIds: ['none', 'neon-ring', 'matte', 'title-constancia'],
    equipped: {
      avatarFrame: 'none',
      cardFinish: 'matte',
      banner: 'none',
      globalTheme: null,
      title: null,
      pinnedAchievementCodes: pinnedCodes,
      profileTheme: 'none',
      profileThemeConfig: null,
      paletteMode: 'palette',
    },
    unlockedAchievements,
  });

  // Fallback registrado por el caller antes de los mocks específicos

  const buildProfilePayload = () => ({
    user: {
      id: MOBILE_USER.id,
      name: MOBILE_USER.name,
      email: MOBILE_USER.email,
      avatarUrl: null,
      bannerUrl: null,
      profileQuote: 'Constancia diaria',
      registeredAt: '2026-10-01T00:00:00.000Z',
      planTier: 'basico',
      cosmeticPoints: 250,
      isGoogleUser: false,
      hasPassword: true,
      initialWeight: 80,
      currentWeight: 78.5,
      targetWeight: 75,
      height: 178,
      weightHistory: [
        { date: 'Inicio', weight: 80 },
        { date: '12/01', weight: 78.5 },
      ],
      sideQuests: [],
    },
    stats: {
      totalChallengesCompleted: 0,
      totalDaysCompleted: 13,
      totalWeightLost: 1.5,
    },
    achievements,
    ...(options.includeNewlyUnlocked
      ? {
          newlyUnlockedAchievements: [
            {
              code: 'first_day',
              title: 'Primer Paso',
              tier: 'bronze',
              xpReward: 50,
            },
            {
              code: 'streak_7',
              title: 'Constancia',
              tier: 'silver',
              xpReward: 120,
              rewardCosmetic: {
                type: 'title',
                id: 'title-constancia',
                label: 'Constante',
              },
            },
          ],
        }
      : {}),
    cosmetics: {
      equipped: {
        avatarFrame: 'none',
        cardFinish: 'matte',
        banner: 'none',
        globalTheme: null,
        title: null,
        pinnedAchievementCodes: pinnedCodes,
        profileTheme: 'none',
        profileThemeConfig: null,
        paletteMode: 'palette',
      },
      unlocked: {
        avatarFrames: ['none', 'neon-ring'],
        cardFinishes: ['matte'],
        titles: [{ id: 'title-constancia', label: 'Constante' }],
      },
      ownedIds: [],
      cosmeticPoints: 250,
    },
    publicProfile: {
      enabled: false,
      handle: null,
      showChallenge: true,
    },
    progression: {
      totalXp: 450,
      level: 3,
      rankTitle: 'Iniciado',
      progressPercent: 45,
      currentLevelXp: 150,
      nextLevelXp: 350,
      cosmeticPoints: 250,
      streakShields: 0,
      dailyXpEarned: 50,
      dailyXpCap: 500,
      dailyRoll: { available: false, claimedToday: false },
      weeklyChest: { available: false, claimedThisWeek: false },
      nextReward: null,
      claimableRewards: [],
    },
  });

  await page.route('**/api/users/profile**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildProfilePayload()),
    });
  });

  await page.route('**/api/sync**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        syncVersion: 1,
        challenge: {
          id: 'ch-1',
          difficulty: 'Custom',
          isActive: true,
          startDate: '2026-04-10',
          currentDay: 6,
          streak: 5,
          points: 120,
          achievements: [],
          customGoalsTemplate: [],
          dailyLogs: [],
          periodGoals: [],
        },
        quests: [],
        availableQuests: [],
        profile: buildProfilePayload(),
      }),
    });
  });

  await page.route('**/api/users/cosmetics', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildCosmeticsPayload()),
    });
  });

  await page.route('**/api/users/cosmetics/equip', async (route) => {
    if (route.request().method() === 'PATCH' || route.request().method() === 'PUT') {
      const body = JSON.parse(route.request().postData() || '{}');
      equipRequests.push(body);
      if (Array.isArray(body.pinnedAchievementCodes)) {
        pinnedCodes = body.pinnedAchievementCodes;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildCosmeticsPayload()),
      });
      return;
    }
    await route.continue();
  });

  await page.route('**/api/stats/daily/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        date: '2026-12-06',
        consumed: 1400,
        burned: 300,
        netBalance: 1100,
        dailyGoal: 2000,
        remainingToGoal: 600,
        macros: { proteinG: 90, carbG: 140, fatG: 45, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
        workoutsCount: 1,
        totalWorkoutMin: 40,
        meals: [],
      }),
    });
  });

  await page.route('**/api/strava/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ connected: false }),
    });
  });

  await page.route('**/api/workouts/recent**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ workouts: [] }),
    });
  });

  await page.route('**/api/health/sync/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        syncVersion: 1,
        dailyStats: {
          date: '2026-12-06',
          consumed: 1400,
          burned: 300,
          netBalance: 1100,
          dailyGoal: 2000,
          remainingToGoal: 600,
          macros: { proteinG: 90, carbG: 140, fatG: 45, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
          workoutsCount: 1,
          totalWorkoutMin: 40,
          meals: [],
        },
        stravaConnected: false,
        recentWorkouts: [],
      }),
    });
  });

  return { equipRequests };
}

test.describe('Achievements System E2E', () => {
  test.describe('Mobile Viewport (375x812)', () => {
    test.use({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
    });

    test('muestra toasts de desbloqueo, resumen ProfileAchievements, filtros/paginación en AchievementsSheet y pasa Axe a11y', async ({
      page,
    }) => {
      await seedMobileSession(page, { appearance: 'dark' });
      await seedAchievementNotifications(page, true);
      await suppressNextDevTools(page);
      await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      await mockSessionApis(page);
      await setupProfileMocks(page, { includeNewlyUnlocked: true });

      await page.goto('/profile');

      // 1. Toasts de desbloqueo al cargar /profile
      await expect(page.getByText('Logro desbloqueado: Primer Paso (+50 XP)')).toBeVisible();
      await expect(
        page.getByText('Logro desbloqueado: Constancia (+120 XP · Desbloqueaste Constante)')
      ).toBeVisible();

      // 2. Abrir hoja resumen ProfileAchievements desde el acceso directo de /profile (disponible en todos los planes)
      await page.getByRole('button', { name: /Logros\s+5\/25/ }).click();
      const achievementsSection = page.getByRole('dialog', { name: 'Logros' });
      await expect(achievementsSection).toContainText('5 de 25');
      await expect(achievementsSection.getByText('Últimos desbloqueados')).toBeVisible();
      // Los 3 más recientes: squad_member (Dec 5), fasting_1 (Dec 3), workout_1 (Dec 1)
      await expect(achievementsSection.getByText('En Equipo', { exact: true })).toBeVisible();
      await expect(achievementsSection.getByText('Primer Ayuno', { exact: true })).toBeVisible();
      await expect(achievementsSection.getByText('Primera Sesión', { exact: true })).toBeVisible();

      // Próximo logro (streak_14: 13/14 -> singular "Te falta 1 día")
      await expect(achievementsSection.getByText('Pulso Firme')).toBeVisible();
      await expect(achievementsSection.getByText('13/14')).toBeVisible();
      await expect(achievementsSection.getByText('Te falta 1 día para desbloquearlo.')).toBeVisible();

      // Sin overflow horizontal en móvil
      const hasOverflowBefore = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflowBefore).toBe(false);

      // Axe a11y en hoja resumen ProfileAchievements
      const profileAxe = await new AxeBuilder({ page })
        .include('[role="dialog"]')
        .disableRules(['color-contrast'])
        .analyze();
      const seriousProfile = profileAxe.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(seriousProfile).toEqual([]);

      // 3. Abrir AchievementsSheet
      await page.getByRole('button', { name: 'Ver todos los logros' }).click();
      const sheet = page.getByRole('dialog');
      await expect(sheet).toBeVisible();
      await expect(sheet.getByText('5 de 25 desbloqueados.')).toBeVisible();

      // Paginación inicial: 12 tarjetas + botón Ver más
      const cardsInitial = sheet.locator('ul > li');
      await expect(cardsInitial).toHaveCount(12);
      const verMasBtn = sheet.getByRole('button', { name: 'Ver más' });
      await expect(verMasBtn).toBeVisible();
      await verMasBtn.click();
      await expect(cardsInitial).toHaveCount(24);
      await sheet.getByRole('button', { name: 'Ver más' }).click();
      await expect(cardsInitial).toHaveCount(25);

      // Verificar badges de tier, XP y recompensa
      await expect(sheet.getByText('Bronce').first()).toBeVisible();
      await expect(sheet.getByText('Plata').first()).toBeVisible();
      await expect(sheet.getByText('Oro').first()).toBeVisible();
      await expect(sheet.getByText('Platino').first()).toBeVisible();
      await expect(sheet.getByText('Recompensa: Constante')).toBeVisible();

      // 4. Probar los 6 filtros y altura táctil >= 36px
      const expectedFilterCounts: Array<[string, number]> = [
        ['Reto', 7],
        ['Entreno', 6],
        ['Salud', 7],
        ['Misiones', 2],
        ['Squad', 3],
        ['Todas', 12], // resetea paginación a PAGE_SIZE=12
      ];
      for (const [label, count] of expectedFilterCounts) {
        const filterBtn = sheet.getByRole('button', { name: label, exact: true });
        const box = await filterBtn.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(36);
        await filterBtn.click();
        await expect(filterBtn).toHaveAttribute('aria-pressed', 'true');
        await expect(sheet.locator('ul > li')).toHaveCount(count);
      }

      // Sin overflow horizontal con sheet abierto
      const hasOverflowSheet = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflowSheet).toBe(false);

      // Axe a11y con AchievementsSheet abierto
      const sheetAxe = await new AxeBuilder({ page })
        .include('[role="dialog"]')
        .disableRules(['color-contrast'])
        .analyze();
      const seriousSheet = sheetAxe.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(seriousSheet).toEqual([]);
    });

    test('permite fijar hasta 3 logros, bloquea el 4to con toast de error y permite quitar pin en móvil', async ({
      page,
    }) => {
      await seedMobileSession(page, { appearance: 'light' });
      await seedAchievementNotifications(page, false);
      await suppressNextDevTools(page);
      await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      await mockSessionApis(page);
      const { equipRequests } = await setupProfileMocks(page, {
        initialPins: ['first_day', 'streak_7'],
      });

      await page.goto('/profile');
      await page.getByRole('button', { name: /Logros\s+5\/25/ }).click();
      await page.getByRole('button', { name: 'Ver todos los logros' }).click();
      const sheet = page.getByRole('dialog');
      await expect(sheet).toBeVisible();

      // Cargar todos para ver todos los desbloqueados
      await sheet.getByRole('button', { name: 'Ver más' }).click();
      await sheet.getByRole('button', { name: 'Ver más' }).click();

      // Fijar 3ro (workout_1: Primera Sesión)
      const primeraSesionCard = sheet.locator('li').filter({
        has: page.getByRole('heading', { name: 'Primera Sesión', exact: true }),
      });
      await primeraSesionCard.getByRole('button', { name: 'Fijar' }).click();

      await expect.poll(() => equipRequests.length).toBe(1);
      expect(equipRequests[0].pinnedAchievementCodes).toEqual([
        'first_day',
        'streak_7',
        'workout_1',
      ]);
      await expect(primeraSesionCard.getByRole('button', { name: 'Fijado' })).toBeVisible();

      // Intentar fijar 4to (fasting_1: Primer Ayuno) -> toast de error y NO llama a PUT
      const primerAyunoCard = sheet.locator('li').filter({
        has: page.getByRole('heading', { name: 'Primer Ayuno', exact: true }),
      });
      await primerAyunoCard.getByRole('button', { name: 'Fijar' }).click();
      await expect(page.getByText('Podés fijar hasta 3 insignias en tu vitrina.')).toBeVisible();
      expect(equipRequests).toHaveLength(1);

      // Quitar pin de workout_1
      await primeraSesionCard.getByRole('button', { name: 'Fijado' }).click();
      await expect.poll(() => equipRequests.length).toBe(2);
      expect(equipRequests[1].pinnedAchievementCodes).toEqual(['first_day', 'streak_7']);
      await expect(primeraSesionCard.getByRole('button', { name: 'Fijar' })).toBeVisible();
    });
  });

  test.describe('Desktop Viewport (1280x800)', () => {
    test.use({
      viewport: { width: 1280, height: 800 },
    });

    test('renderiza logros, filtros y fijado correctamente en escritorio', async ({ page }) => {
      await seedMobileSession(page, { appearance: 'dark' });
      await seedAchievementNotifications(page, false);
      await suppressNextDevTools(page);
      await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      await mockSessionApis(page);
      await setupProfileMocks(page, { initialPins: ['first_day'] });

      await page.goto('/profile');
      await page.getByRole('button', { name: /Logros\s+5\/25/ }).click();
      await expect(page.getByText('5 de 25')).toBeVisible();

      await page.getByRole('button', { name: 'Ver todos los logros' }).click();
      const sheet = page.getByRole('dialog');
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Salud', exact: true }).click();
      await expect(sheet.locator('ul > li')).toHaveCount(7);
    });
  });
});
